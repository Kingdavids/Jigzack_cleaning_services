import { TIMEZONE } from "@/lib/config/business";

// The festive touches show from 20 to 26 December, Lagos time. 20 December is
// also the day December's invoices are made (see invoiceDayFor), so customers
// see the greeting alongside the invoice.
export const CHRISTMAS_FROM = 20;
export const CHRISTMAS_TO = 26;

export function isChristmasSeason(now: Date = new Date()) {
    const [, month, day] = now.toLocaleDateString("en-CA", { timeZone: TIMEZONE }).split("-").map(Number);

    return month === 12 && day >= CHRISTMAS_FROM && day <= CHRISTMAS_TO;
}
