import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InflowReport } from "@/lib/finance/inflowPdf";
import { summarizeBilling, summarizeReceipts, type Receipt } from "@/lib/finance/inflow";
import { parsePeriod } from "@/lib/finance/period";

const receipts: Receipt[] = [
    { day: "2026-12-14", at: "2026-12-14T09:00:00Z", payer: "Ada Obi", amount: 40000, kind: "part payment", invoiceMonth: "December 2026", method: "Transfer", reference: null },
    { day: "2026-12-15", at: "2026-12-15T09:00:00Z", payer: "Ngozi Estate", amount: 300000, kind: "advance payment", invoiceMonth: null, method: null, reference: null },
];

const report: InflowReport = {
    period: parsePeriod("this month", new Date("2026-12-22T22:00:00Z")),
    receipts,
    summary: summarizeReceipts(receipts),
    billing: summarizeBilling("December 2026", [{ amount: 500000, arrears: 0, status: "pending", amount_paid: 340000 }]),
    madeAt: "22 Dec 2026",
};

vi.mock("@/lib/telegram/links", async (original) => ({
    ...(await original<typeof import("@/lib/telegram/links")>()),
    linkedAdmins: async () => [{ id: "boss", chatId: "111" }],
}));

vi.mock("@/lib/finance/report", async (original) => ({
    ...(await original<typeof import("@/lib/finance/report")>()),
    buildReportFor: async () => ({ report, pdf: new Uint8Array([37, 80, 68, 70]), filename: "money-received-this-month-2026-12-01.pdf" }),
}));

const { handleMessage } = await import("@/lib/telegram/assistant");

const ask = (text: string) => handleMessage({} as SupabaseClient, { chat: { id: 111, type: "private" }, text });

let texts: string[];
let documents: { name: string; caption: string }[];
let aiCalls: number;

beforeEach(() => {
    texts = [];
    documents = [];
    aiCalls = 0;

    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        if (url.includes("api.anthropic.com")) aiCalls += 1;
        if (url.endsWith("/sendMessage")) texts.push(JSON.parse(String(init.body)).text);
        if (url.endsWith("/sendDocument")) {
            const form = init.body as FormData;
            documents.push({ name: (form.get("document") as File).name, caption: String(form.get("caption")) });
        }
        return new Response(JSON.stringify({ ok: true, result: {} }));
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("money questions on Telegram", () => {
    it("sends the PDF when asked, with the total in its caption, and never calls the AI", async () => {
        await ask("Prepare the income for this month as a PDF");

        expect(documents).toEqual([{ name: "money-received-this-month-2026-12-01.pdf", caption: "This month: NGN 340,000 received from 2 payments." }]);
        expect(texts).toEqual([]);
        expect(aiCalls).toBe(0);
    });

    it("explains who paid and how the total was reached, with the AI off", async () => {
        await ask("How much did we make this month, and who paid?");

        const answer = texts.join("\n");

        expect(answer).toContain("Received: NGN 340,000 from 2 payments.");
        expect(answer).toContain("NGN 300,000 from 1 advance payment");
        expect(answer).toContain("NGN 40,000 from 1 part payment");
        expect(answer).toContain("14 Dec: Ada Obi, NGN 40,000");
        expect(answer).toContain("15 Dec: Ngozi Estate, NGN 300,000 (advance)");
        expect(answer).toContain("Expected from the December 2026 invoices: NGN 500,000 across 1 invoice.");
        expect(answer).toContain("Still to come: NGN 160,000");
        expect(aiCalls).toBe(0);
    });

    it("does not answer who owes money with an income summary", async () => {
        await ask("Who owes us the most?");

        expect(texts.join("\n")).not.toContain("Received:");
        expect(texts.join("\n")).toContain("not switched on");
    });

    it("says what it can make when a file is asked for about something else", async () => {
        await ask("PDF of tomorrow's pickups");

        expect(documents).toEqual([]);
        expect(texts.join("\n")).toContain("PDF of payments this week");
    });
});
