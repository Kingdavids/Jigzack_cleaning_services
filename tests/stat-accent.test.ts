import { describe, expect, it } from "vitest";
import { accentFor } from "@/components/dashboard/StatCard";

describe("accentFor", () => {
    it("gives the same colour to the same label", () => {
        expect(accentFor("Unpaid invoices")).toBe(accentFor("Unpaid invoices"));
    });

    it("always returns one of the accent classes and uses more than one colour", () => {
        const labels = ["Customers", "Revenue", "Tasks today", "Unpaid", "Stock", "Messages"];
        const used = new Set(labels.map(accentFor));
        for (const a of used) expect(a).toMatch(/^accent-/);
        expect(used.size).toBeGreaterThan(1);
    });
});
