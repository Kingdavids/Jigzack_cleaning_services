import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pickupState } from "@/lib/ai/assistant";
import { alertText, handleMessage } from "@/lib/telegram/assistant";
import { splitMessage, telegramAdmins } from "@/lib/telegram/bot";

// Stands in for Telegram and records what would be sent. Nothing leaves here.
function standIn() {
    const sent: { chat_id: string; text?: string }[] = [];

    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
    vi.stubEnv("TELEGRAM_ADMINS", "111:boss@example.test, 222:left@example.test");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        if (url.endsWith("/sendMessage")) sent.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ ok: true, result: {} }));
    });

    return sent;
}

// A database holding one approved admin, boss@example.test.
const database = {
    from: () => {
        const query = {
            select: () => query,
            eq: () => query,
            in: async () => ({ data: [{ id: "a1", email: "boss@example.test" }], error: null }),
        };
        return query;
    },
} as unknown as SupabaseClient;

const message = (id: number, text: string, type = "private") => ({ chat: { id, type }, text });

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("who the Telegram bot talks to", () => {
    it("reads the list, leaving out groups and broken entries", () => {
        expect([...telegramAdmins("111:Boss@Example.test, -100123:g@example.test, 333, :x@y.z")]).toEqual([["111", "boss@example.test"]]);
    });

    it("tells a stranger only their chat number", async () => {
        const sent = standIn();
        await handleMessage(database, message(999, "Who owes us money?"));

        expect(sent).toHaveLength(1);
        expect(sent[0].text).toBe("This is a private bot. Your chat ID is 999.");
    });

    it("stops answering someone who is no longer an admin", async () => {
        const sent = standIn();
        await handleMessage(database, message(222, "/briefing"));

        expect(sent[0].text).toContain("private bot");
    });

    it("welcomes an admin and ignores groups", async () => {
        const sent = standIn();
        await handleMessage(database, message(111, "/start"));
        await handleMessage(database, message(111, "/start", "group"));

        expect(sent).toHaveLength(1);
        expect(sent[0].text).toContain("/briefing");
    });
});

describe("what the bot sends", () => {
    it("groups alerts that arrive together", () => {
        const alerts = Array.from({ length: 18 }, (_, i) => ({ id: String(i), title: `Alert ${i}`, body: i ? null : "Details" }));
        const text = alertText(alerts);

        expect(text).toContain("Alert 0\nDetails");
        expect(text).toContain("and 3 more");
        expect(text).not.toContain("Alert 17");
    });

    it("breaks long messages between lines", () => {
        const pieces = splitMessage("aaaa\nbbbb\ncccc", 10);

        expect(pieces).toEqual(["aaaa\nbbbb", "cccc"]);
        expect(splitMessage("x".repeat(25), 10)).toEqual(["x".repeat(10), "x".repeat(10), "x".repeat(5)]);
    });

    it("says plainly whether a driver marked a pickup", () => {
        const task = { status: "completed", scheduled_date: "2026-12-12", employee_id: "d", completed_at: "2026-12-12T16:00:00+00:00" };

        expect(pickupState(task)).toContain("not marked by a driver");
        expect(pickupState({ ...task, status: "pending", completed_at: null })).toBe("pending");
    });
});
