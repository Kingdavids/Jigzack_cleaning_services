import { describe, expect, it } from "vitest";
import { isChristmasSeason } from "@/lib/season";
import { billingMonthKey, billingMonthLabel, invoiceDayFor, nextInvoiceDate, tooEarlyToBill } from "@/lib/billing/pricing";

describe("Christmas season", () => {
    it("runs from 20 to 26 December, Lagos time", () => {
        expect(isChristmasSeason(new Date("2026-12-19T22:30:00Z"))).toBe(false);
        expect(isChristmasSeason(new Date("2026-12-19T23:30:00Z"))).toBe(true);
        expect(isChristmasSeason(new Date("2026-12-25T12:00:00Z"))).toBe(true);
        expect(isChristmasSeason(new Date("2026-12-26T22:30:00Z"))).toBe(true);
        expect(isChristmasSeason(new Date("2026-12-26T23:30:00Z"))).toBe(false);
        expect(isChristmasSeason(new Date("2026-11-22T12:00:00Z"))).toBe(false);
    });
});

describe("December invoices", () => {
    it("start on the 20th, every other month on the 25th", () => {
        expect(invoiceDayFor(12)).toBe(20);
        expect(invoiceDayFor(11)).toBe(25);
        expect(invoiceDayFor(1)).toBe(25);
    });

    it("make December the billing month from 20 December until the 24th of January", () => {
        expect(billingMonthLabel(new Date("2026-12-19T12:00:00Z"))).toBe("November 2026");
        expect(billingMonthLabel(new Date("2026-12-19T23:30:00Z"))).toBe("December 2026");
        expect(billingMonthKey(new Date("2026-12-31T12:00:00Z"))).toBe("2026-12");
        expect(billingMonthLabel(new Date("2027-01-24T12:00:00Z"))).toBe("December 2026");
        expect(billingMonthLabel(new Date("2027-01-25T12:00:00Z"))).toBe("January 2027");
        expect(billingMonthLabel(new Date("2026-11-26T12:00:00Z"))).toBe("November 2026");
    });

    it("tell an admin billing December early to wait for the 20th", () => {
        expect(tooEarlyToBill("December 2026", new Date("2026-12-10T12:00:00Z"))).toMatch(/start on 20 December/);
        expect(tooEarlyToBill("December 2026", new Date("2026-12-21T12:00:00Z"))).toBeNull();
    });

    it("tell a customer when their next invoice appears", () => {
        const day = (today: string) => nextInvoiceDate(today).toISOString().slice(0, 10);

        expect(day("2026-12-10")).toBe("2026-12-20");
        expect(day("2026-12-20")).toBe("2027-01-25");
        expect(day("2026-12-28")).toBe("2027-01-25");
        expect(day("2027-01-10")).toBe("2027-01-25");
        expect(day("2026-11-05")).toBe("2026-11-25");
        expect(day("2026-11-25")).toBe("2026-12-20");
    });
});
