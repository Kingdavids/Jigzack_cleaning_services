import { describe, expect, it } from "vitest";
import { amountDue, type DueInvoice } from "@/lib/customer/amountDue";

const invoice = (id: string, month: string | null, created: string, over: Partial<DueInvoice> = {}): DueInvoice => ({
    id,
    amount: 10000,
    arrears: 0,
    status: "pending",
    amount_paid: 0,
    invoice_month: month,
    created_at: created,
    ...over,
});

describe("what a customer has to pay", () => {
    it("adds earlier unpaid months to this month's as arrears", () => {
        const due = amountDue(
            [invoice("dec", "December 2026", "2026-11-25"), invoice("nov", "November 2026", "2026-10-25", { amount_paid: 4000 }), invoice("oct", "October 2026", "2026-09-25", { status: "paid" })],
            "December 2026"
        );

        expect(due).toMatchObject({ total: 16000, charges: 10000, arrears: 6000, onlyEarlier: true });
        expect(due.current?.id).toBe("dec");
        expect(due.unpaid.map((i) => i.id)).toEqual(["nov", "dec"]);
    });

    it("counts arrears on the current invoice as arrears", () => {
        expect(amountDue([invoice("a", "December 2026", "2026-11-25", { arrears: 2500 })], "December 2026")).toMatchObject({ total: 12500, charges: 10000, arrears: 2500 });
    });

    it("falls back to the latest monthly invoice, not a newer sale", () => {
        const due = amountDue([invoice("nov", "November 2026", "2026-10-25"), invoice("sale", null, "2026-11-02")], "December 2026");

        expect(due.current?.id).toBe("nov");
        expect(due).toMatchObject({ total: 20000, onlyEarlier: false });
    });

    it("is zero with no invoices", () => {
        expect(amountDue([], "December 2026")).toMatchObject({ current: null, total: 0, arrears: 0 });
    });
});
