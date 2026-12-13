import { describe, expect, it } from "vitest";
import { earlierUnpaidFor, type UnregisteredInvoice } from "@/lib/billing/unregistered";

const invoice = (id: string, month: string, over: Partial<UnregisteredInvoice> = {}, to: Record<string, string> = {}): UnregisteredInvoice => ({
    id,
    amount: 10000,
    arrears: 0,
    status: "pending",
    amount_paid: 0,
    invoice_month: month,
    created_at: `2026-${month}-25T09:00:00Z`,
    bill_to: { full_name: "Ada Obi", phone: "0803 123 4567", address: "1 Palm Street", ...to },
    ...over,
});

describe("arrears for people who are not registered", () => {
    const now = invoice("now", "12");

    it("adds up what is still owed on older invoices, oldest first", () => {
        const rows = [invoice("nov", "11", { amount_paid: 4000 }), invoice("oct", "10"), now];

        expect(earlierUnpaidFor(rows, now).map((row) => [row.id, row.balance])).toEqual([
            ["oct", 10000],
            ["nov", 6000],
        ]);
    });

    it("leaves out paid and later invoices, other people and their other properties", () => {
        const rows = [
            invoice("paid", "09", { status: "paid" }),
            invoice("other-person", "10", {}, { full_name: "Bola", phone: "0809 999 0000" }),
            invoice("other-property", "11", {}, { address: "9 Cedar Close" }),
            invoice("next", "12", { created_at: "2026-12-30T00:00:00Z" }),
        ];

        expect(earlierUnpaidFor(rows, now)).toEqual([]);
    });

    it("matches the same phone number written differently", () => {
        const rows = [invoice("oct", "10", {}, { phone: "+234 803 123 4567" })];

        expect(earlierUnpaidFor(rows, now)).toHaveLength(1);
    });
});
