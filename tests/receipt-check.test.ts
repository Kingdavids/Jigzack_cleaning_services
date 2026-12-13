import { describe, expect, it } from "vitest";
import { accountMatches, checkReceipt, receiptMediaType, type ExpectedPayment, type ReceiptReading } from "@/lib/ai/receipt";

const expected: ExpectedPayment = {
    amount: 5000,
    invoicedOn: "2026-11-25",
    today: "2026-12-13",
    accountName: "JIGZACK CLEANING SERVICES",
    accounts: [
        { bank: "Sterling Bank", number: "0079266810" },
        { bank: "GTBank", number: "0562133368" },
    ],
};

const reading = (over: Partial<ReceiptReading> = {}): ReceiptReading => ({
    is_payment_receipt: true,
    status: "successful",
    amount: 5000,
    currency: "NGN",
    date: "2026-12-01",
    recipient_name: "Jigzack Cleaning Services",
    recipient_account: "0079266810",
    recipient_bank: "Sterling Bank",
    sender_name: "Ade Balogun",
    reference: "REF123",
    concerns: null,
    ...over,
});

const tones = (over: Partial<ReceiptReading>) => checkReceipt(reading(over), expected).map((f) => f.tone);
const messages = (over: Partial<ReceiptReading>) => checkReceipt(reading(over), expected).map((f) => f.text).join(" ");

describe("checking a receipt against what is owed", () => {
    it("passes a receipt that agrees", () => {
        expect(tones({})).toEqual(["good", "good"]);
    });

    it("says when the amount is short or over", () => {
        expect(messages({ amount: 3000 })).toContain("less than");
        expect(messages({ amount: 6000 })).toContain("more than");
        expect(tones({ amount: null })).toContain("warn");
    });

    it("flags money sent to someone else", () => {
        expect(tones({ recipient_account: "1234567890" })).toContain("bad");
        expect(tones({ recipient_account: null, recipient_name: "Another Company Ltd" })).toContain("bad");
        expect(tones({ recipient_account: null })).toContain("warn");
    });

    it("flags a failed or pending transfer, another currency and odd dates", () => {
        expect(tones({ status: "failed" })).toContain("bad");
        expect(tones({ status: "pending" })).toContain("warn");
        expect(tones({ currency: "USD" })).toContain("bad");
        expect(tones({ date: "2027-01-01" })).toContain("bad");
        expect(messages({ date: "2026-10-30" })).toContain("before this invoice");
        expect(messages({ concerns: "The amount looks edited." })).toContain("looks edited");
    });

    it("stops at once when it is not a receipt", () => {
        expect(checkReceipt(reading({ is_payment_receipt: false }), expected)).toHaveLength(1);
    });

    it("matches account numbers the bank has partly hidden", () => {
        expect(accountMatches("007****810", "0079266810")).toBe(true);
        expect(accountMatches("******6810", "0079266810")).toBe(true);
        expect(accountMatches("XXXX6810", "0079266810")).toBe(true);
        expect(accountMatches("007 926 6810", "0079266810")).toBe(true);
        expect(accountMatches("******1111", "0079266810")).toBe(false);
        expect(accountMatches("***10", "0079266810")).toBeNull();
    });

    it("knows which files the AI can open", () => {
        expect(receiptMediaType("a/b/receipt.JPG")).toBe("image/jpeg");
        expect(receiptMediaType("a/b/receipt.pdf")).toBe("application/pdf");
        expect(receiptMediaType("a/b/receipt.heic")).toBeNull();
    });
});
