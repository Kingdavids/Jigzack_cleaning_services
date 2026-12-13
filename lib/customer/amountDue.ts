import { balanceOf, round2, type Payable } from "@/lib/billing/balance";

export type DueInvoice = Payable & { id: string; invoice_month: string | null; created_at: string };

// What a customer has to pay, for the top of their home page. The current
// invoice is this month's, or their latest monthly one before it appears.
// Sales and other one-off invoices have no month, so they are only "current"
// when there is nothing else.
export function amountDue<T extends DueInvoice>(invoices: T[], monthLabel: string) {
    const newestFirst = [...invoices].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const current = newestFirst.find((i) => i.invoice_month === monthLabel) ?? newestFirst.find((i) => i.invoice_month) ?? newestFirst[0] ?? null;

    const unpaid = invoices.filter((i) => balanceOf(i) > 0).sort((a, b) => a.created_at.localeCompare(b.created_at));
    const others = unpaid.filter((i) => i.id !== current?.id);

    const currentBalance = current ? balanceOf(current) : 0;
    const otherTotal = round2(others.reduce((sum, i) => sum + balanceOf(i), 0));
    // Arrears typed onto the current invoice count as arrears, as they do on the invoice itself.
    const ownArrears = Math.min(Number(current?.arrears ?? 0), currentBalance);

    return {
        current,
        unpaid,
        total: round2(currentBalance + otherTotal),
        charges: round2(currentBalance - ownArrears),
        arrears: round2(ownArrears + otherTotal),
        // False when something newer than the current invoice is also owed (a sale, say).
        onlyEarlier: others.every((i) => current !== null && i.created_at < current.created_at),
    };
}
