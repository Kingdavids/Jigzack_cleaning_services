import type { SupabaseClient } from "@supabase/supabase-js";
import { loadMonthBilling, loadReceipts, summarizeReceipts } from "@/lib/finance/inflow";
import { buildInflowPdf, ngn, type InflowReport } from "@/lib/finance/inflowPdf";
import { parsePeriod } from "@/lib/finance/period";
import { TIMEZONE } from "@/lib/config/business";

// "Make me a PDF of what we received this week." The words that ask for a file,
// and the words that say it is about money.
const FILE_WORDS = /\b(pdf|document|report|statement|download|printable|print)\b/i;
// Money coming in. Questions about who owes money are a different answer, so they are not caught here.
const MONEY_WORDS = /\b(payment|payments|paid|income|inflow|inflows|collect|collected|collection|revenue|receipt|receipts|received|cash|invoices? generated|expected)\b/i;
const OWING_WORDS = /\b(owe|owes|owed|owing|outstanding|debt|debts|debtors|unpaid|arrears|overdue)\b/i;

export const wantsDocument = (text: string) => FILE_WORDS.test(text);
export const isAboutMoney = (text: string) => MONEY_WORDS.test(text) && !OWING_WORDS.test(text);

export async function buildReportFor(supabase: SupabaseClient, text: string, now = new Date()) {
    const period = parsePeriod(text, now);
    const [receipts, billing] = await Promise.all([
        loadReceipts(supabase, period.from, period.to),
        period.month ? loadMonthBilling(supabase, period.month) : Promise.resolve(null),
    ]);

    const report: InflowReport = {
        period,
        receipts,
        summary: summarizeReceipts(receipts),
        billing,
        madeAt: now.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TIMEZONE }),
    };

    const slug = period.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

    return { report, pdf: buildInflowPdf(report), filename: `money-received-${slug}-${period.fromDay}.pdf` };
}

const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const KIND_NOTE = { "part payment": "part payment", "advance payment": "advance payment", "paid in full": "invoice paid in full" } as const;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const SHOWN = 25;

// The same figures as the PDF, as a phone message. Written by the app, not the
// AI, so it works with the AI switched off and the sums are never guessed.
export function inflowMessage(report: InflowReport) {
    const { period, summary, receipts, billing } = report;
    const lines: string[] = [];

    lines.push(`${period.label} (${shortDay(period.fromDay)} to ${shortDay(period.toDay)})`);
    lines.push(`Received: ${ngn(summary.total)} from ${plural(summary.count, "payment")}.`);

    if (summary.byKind.length) {
        lines.push("", "How that is made up:");
        for (const row of summary.byKind) lines.push(`- ${ngn(row.total)} from ${plural(row.count, KIND_NOTE[row.kind])}`);
        lines.push("This is the same as the Collected card on the dashboard.");
    }

    if (receipts.length) {
        lines.push("", "Who paid, and when:");
        for (const r of receipts.slice(-SHOWN)) lines.push(`${shortDay(r.day)}: ${r.payer}, ${ngn(r.amount)}${r.kind === "advance payment" ? " (advance)" : ""}`);
        if (receipts.length > SHOWN) lines.push(`...and ${receipts.length - SHOWN} earlier. Ask for the PDF to see all of them.`);
    }

    if (billing) {
        lines.push(
            "",
            `Expected from the ${billing.month} invoices: ${ngn(billing.totalDue)} across ${plural(billing.invoices, "invoice")}.`,
            `Received against them so far: ${ngn(billing.receivedAgainstThem)}. Still to come: ${ngn(billing.stillToCome)}.`
        );
    }

    lines.push("", "Say \"PDF\" with the same question to get this as a document.");

    return lines.join("\n");
}
