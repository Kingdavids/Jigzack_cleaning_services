import { describe, expect, it } from "vitest";
import { assembleReceipts, summarizeBilling, summarizeReceipts, type ReceiptSources } from "@/lib/finance/inflow";
import { buildInflowPdf } from "@/lib/finance/inflowPdf";
import { parsePeriod } from "@/lib/finance/period";
import { isAboutMoney, wantsDocument } from "@/lib/finance/report";

// Tuesday 22 December 2026, 11pm in Lagos.
const NOW = new Date("2026-12-22T22:00:00Z");

describe("which dates a question means", () => {
    it("takes a week as Monday to today", () => {
        const week = parsePeriod("who paid this week?", NOW);

        expect(week.fromDay).toBe("2026-12-21");
        expect(week.toDay).toBe("2026-12-22");
        expect(week.month).toBeNull();
    });

    it("takes last week as the whole of Monday to Sunday before", () => {
        const week = parsePeriod("income last week", NOW);

        expect([week.fromDay, week.toDay]).toEqual(["2026-12-14", "2026-12-20"]);
    });

    it("treats a Lagos late-night payment as that day, not the next UTC day", () => {
        // 23:30 Lagos on the 22nd is 22:30 UTC: still the 22nd either way, but
        // 00:30 Lagos on the 23rd is 23:30 UTC on the 22nd.
        const period = parsePeriod("today", new Date("2026-12-22T23:30:00Z"));

        expect(period.fromDay).toBe("2026-12-23");
    });

    it("names a month the way invoices do", () => {
        expect(parsePeriod("inflow this month", NOW).month).toBe("December 2026");
        expect(parsePeriod("report for last month", NOW).month).toBe("November 2026");
        expect(parsePeriod("what did we get in October", NOW).month).toBe("October 2026");
    });

    it("stops the current month at today and a past month at its last day", () => {
        expect(parsePeriod("this month", NOW).toDay).toBe("2026-12-22");
        expect(parsePeriod("november", NOW).toDay).toBe("2026-11-30");
    });

    it("reads a month name from the previous year when it is still ahead", () => {
        expect(parsePeriod("what did we get in december", new Date("2026-03-10T10:00:00Z")).month).toBe("December 2025");
    });

    it("spans a year change for last month", () => {
        const period = parsePeriod("last month", new Date("2027-01-05T10:00:00Z"));

        expect([period.fromDay, period.toDay]).toEqual(["2026-12-01", "2026-12-31"]);
    });
});

const sources = (): ReceiptSources => ({
    installments: [
        { payment_id: "inv-ada", amount: 40000, method: "Transfer", reference: "T1", paid_at: "2026-12-14T09:00:00Z" },
        { payment_id: "inv-ada", amount: 10000, method: "Cash", reference: null, paid_at: "2026-12-20T09:00:00Z" },
        { payment_id: "inv-bola", amount: 25000, method: null, reference: null, paid_at: "2026-12-21T12:00:00Z" },
    ],
    invoices: [
        { id: "inv-ada", invoice_month: "December 2026", customer: { full_name: "Ada Obi" } },
        { id: "inv-bola", invoice_month: "November 2026", bill_to: { full_name: "Bola Grace Hotel" }, customer: null },
        { id: "inv-old", invoice_month: "October 2026", customer: { full_name: "Chidi Eze" } },
    ],
    advances: [
        { amount: 300000, method: "Transfer", reference: null, paid_at: "2026-12-15T08:00:00Z", covered_months: ["January 2027", "February 2027"], customer: { full_name: "Ngozi Estate" } },
    ],
    paidInvoices: [
        // Paid in one go before part payments existed: counts, at its full total.
        { id: "inv-old", amount: 15000, arrears: 5000, status: "paid", invoice_month: "October 2026", customer: { full_name: "Chidi Eze" }, paid_at: "2026-12-16T10:00:00Z", payment_method: "Cash" },
        // Settled from an advance payment: not new money.
        { id: "inv-adv", amount: 150000, arrears: 0, status: "paid", invoice_month: "December 2026", customer: { full_name: "Ngozi Estate" }, paid_at: "2026-12-15T08:00:01Z", payment_method: "Advance payment" },
        // Already counted through its part payments.
        { id: "inv-ada", amount: 50000, arrears: 0, status: "paid", invoice_month: "December 2026", customer: { full_name: "Ada Obi" }, paid_at: "2026-12-20T09:00:00Z", payment_method: "Cash" },
    ],
    installmentsOfPaid: [{ payment_id: "inv-ada" }, { payment_id: "inv-ada" }],
});

describe("money received, worked out like the dashboard", () => {
    it("counts part payments, advances and one-go invoices, and nothing twice", () => {
        const receipts = assembleReceipts(sources());
        const summary = summarizeReceipts(receipts);

        // 40,000 + 10,000 + 25,000 + 300,000 + 20,000 (15,000 plus 5,000 arrears)
        expect(summary.total).toBe(395000);
        expect(summary.count).toBe(5);
        expect(summary.byKind).toEqual([
            { kind: "part payment", total: 75000, count: 3 },
            { kind: "advance payment", total: 300000, count: 1 },
            { kind: "paid in full", total: 20000, count: 1 },
        ]);
    });

    it("leaves out an invoice paid from an advance payment", () => {
        expect(assembleReceipts(sources()).some((r) => r.payer === "Ngozi Estate" && r.kind === "paid in full")).toBe(false);
    });

    it("names who paid, falling back to the person billed when they are not registered", () => {
        const payers = assembleReceipts(sources()).map((r) => r.payer);

        expect(payers).toContain("Bola Grace Hotel");
        expect(payers).toContain("Ada Obi");
    });

    it("lists them oldest first, and totals each day", () => {
        const receipts = assembleReceipts(sources());
        const days = summarizeReceipts(receipts).byDay;

        expect(receipts.map((r) => r.day)).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-20", "2026-12-21"]);
        expect(days.find((d) => d.day === "2026-12-15")).toEqual({ day: "2026-12-15", total: 300000, count: 1 });
        expect(days.reduce((sum, d) => sum + d.total, 0)).toBe(395000);
    });

    it("dates a late-evening Lagos payment on the Lagos day", () => {
        const [receipt] = assembleReceipts({
            ...sources(),
            installments: [{ payment_id: "inv-ada", amount: 1000, method: null, reference: null, paid_at: "2026-12-21T23:30:00Z" }],
            advances: [],
            paidInvoices: [],
            installmentsOfPaid: [],
        });

        expect(receipt.day).toBe("2026-12-22");
    });

    it("adds money without floating point drift", () => {
        const receipts = assembleReceipts({
            ...sources(),
            installments: [0.1, 0.2, 0.3].map((amount) => ({ payment_id: "inv-ada", amount, method: null, reference: null, paid_at: "2026-12-14T09:00:00Z" })),
            advances: [],
            paidInvoices: [],
            installmentsOfPaid: [],
        });

        expect(summarizeReceipts(receipts).total).toBe(0.6);
    });
});

describe("what the month's invoices add up to", () => {
    it("separates the month's charges from earlier balances carried on, and what is still to come", () => {
        const billing = summarizeBilling("December 2026", [
            { amount: 50000, arrears: 0, status: "paid" },
            { amount: 50000, arrears: 20000, status: "pending", amount_paid: 30000 },
            { amount: 80000, arrears: 0, status: "pending", amount_paid: 0 },
            // A failed invoice is not owed.
            { amount: 99999, arrears: 0, status: "failed" },
        ]);

        expect(billing.invoices).toBe(3);
        expect(billing.serviceCharges).toBe(180000);
        expect(billing.arrearsCarried).toBe(20000);
        expect(billing.totalDue).toBe(200000);
        expect(billing.receivedAgainstThem).toBe(80000);
        expect(billing.stillToCome).toBe(120000);
        expect(billing.receivedAgainstThem + billing.stillToCome).toBe(billing.totalDue);
        expect(billing.fullyPaid).toBe(1);
    });
});

describe("asking for a document", () => {
    it("knows a request for a file about money", () => {
        expect(wantsDocument("Prepare the payments for this week as a PDF")).toBe(true);
        expect(wantsDocument("send me a report of income")).toBe(true);
        expect(isAboutMoney("pdf of who paid this week")).toBe(true);
    });

    it("does not treat an ordinary question as a request for a file", () => {
        expect(wantsDocument("Who paid this week?")).toBe(false);
        expect(wantsDocument("How much did we make this week?")).toBe(false);
    });

    it("asks what the file is about when it is not about money", () => {
        expect(wantsDocument("make a pdf of tomorrow's pickups")).toBe(true);
        expect(isAboutMoney("make a pdf of tomorrow's pickups")).toBe(false);
    });
});

describe("the PDF", () => {
    const period = parsePeriod("december", NOW);
    const receipts = assembleReceipts(sources());

    const report = {
        period,
        receipts,
        summary: summarizeReceipts(receipts),
        billing: summarizeBilling("December 2026", [{ amount: 50000, arrears: 0, status: "paid" }]),
        madeAt: "22 Dec 2026, 23:00",
    };

    it("is a real PDF", () => {
        const pdf = buildInflowPdf(report);

        expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
        expect(pdf.length).toBeGreaterThan(2000);
    });

    it("still builds with no payments, and with hundreds across several pages", () => {
        expect(buildInflowPdf({ ...report, receipts: [], summary: summarizeReceipts([]), billing: null }).length).toBeGreaterThan(1000);

        const many = Array.from({ length: 400 }, (_, i) => ({
            ...receipts[0],
            payer: `Customer number ${i} with quite a long registered name`,
            day: `2026-12-${String((i % 22) + 1).padStart(2, "0")}`,
        }));

        const big = buildInflowPdf({ ...report, receipts: many, summary: summarizeReceipts(many) });
        const pages = new TextDecoder("latin1").decode(big).match(/\/Type\s*\/Page\b/g)?.length ?? 0;

        expect(pages).toBeGreaterThan(5);
    });
});

describe("reading more than 1000 payments", () => {
    it("reads every page, so a busy month is not cut short", async () => {
        const { loadReceipts } = await import("@/lib/finance/inflow");
        const installments = Array.from({ length: 1500 }, (_, i) => ({ id: String(i).padStart(5, "0"), payment_id: "inv-ada", amount: 100, method: null, reference: null, paid_at: "2026-12-14T09:00:00Z" }));
        const requests: string[] = [];

        const client = {
            from(table: string) {
                let range: [number, number] = [0, 999];
                const rows = table === "payment_installments" ? installments : table === "payments" ? [{ id: "inv-ada", invoice_month: "December 2026", customer: { full_name: "Ada Obi" } }] : [];
                const query = {
                    select: () => query,
                    gte: () => query,
                    lt: () => query,
                    eq: () => query,
                    in: () => query,
                    order: () => query,
                    range: (a: number, b: number) => ((range = [a, b]), requests.push(`${table}:${a}`), query),
                    then: (resolve: (value: unknown) => unknown) => resolve({ data: rows.slice(range[0], range[1] + 1), error: null }),
                };
                return query;
            },
        };

        const receipts = await loadReceipts(client as never, "2026-12-01T00:00:00+01:00", "2027-01-01T00:00:00+01:00");

        expect(receipts).toHaveLength(1500);
        expect(summarizeReceipts(receipts).total).toBe(150000);
        expect(requests).toContain("payment_installments:1000");
    });
});
