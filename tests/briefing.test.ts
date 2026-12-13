import { describe, expect, it } from "vitest";
import { briefingHtml, briefingLines, markedByDriver, owedSummary, pickupCounts, type BriefingFacts, type TaskForBriefing } from "@/lib/ai/briefing";

const task = (over: Partial<TaskForBriefing> = {}): TaskForBriefing => ({
    status: "completed",
    scheduled_date: "2026-12-12",
    completed_at: "2026-12-12T09:14:03.201+00:00",
    employee_id: "driver",
    ...over,
});

describe("the daily briefing's figures", () => {
    it("tells a driver's own finish from the automatic 5pm one", () => {
        expect(markedByDriver(task())).toBe(true);
        expect(markedByDriver(task({ completed_at: "2026-12-12T16:00:00+00:00" }))).toBe(false);
        expect(markedByDriver(task({ status: "pending", completed_at: null }))).toBe(false);
    });

    it("counts yesterday's unmarked pickups and today's with no driver", () => {
        const counts = pickupCounts(
            [
                task(),
                task({ completed_at: "2026-12-12T16:00:00+00:00" }),
                task({ status: "pending", completed_at: null }),
                task({ status: "declined" }),
                task({ scheduled_date: "2026-12-13", status: "pending", completed_at: null, employee_id: null }),
            ],
            "2026-12-12",
            "2026-12-13"
        );

        expect(counts).toEqual({ yesterday: { pickups: 3, notMarkedByDriver: 2 }, today: { pickups: 1, withoutDriver: 1 } });
    });

    it("adds up what is owed and who is furthest behind", () => {
        const { money, furthestBehind } = owedSummary([
            { key: "a", name: "Ade", balance: 5000 },
            { key: "a", name: "Ade", balance: 5000 },
            { key: "b", name: "Bola", balance: 2000 },
            { key: "c", name: "Chi", balance: 0 },
        ]);

        expect(money).toEqual({ owed: 12000, accountsOwing: 2, accountsTwoOrMoreBehind: 1 });
        expect(furthestBehind).toEqual([{ name: "Ade", invoices: 2, owed: 10000 }]);
    });

    it("writes the figures out, and keeps names safe in the email", () => {
        const facts: BriefingFacts = {
            day: "2026-12-13",
            yesterday: { pickups: 3, notMarkedByDriver: 2, collected: 15000 },
            today: { pickups: 4, withoutDriver: 1 },
            waiting: { transfersToConfirm: 2, registrationFeesToConfirm: 0, signups: 1, expenses: 1, expensesTotal: 3000, unreadMessages: 5 },
            money: { owed: 12000, accountsOwing: 2, accountsTwoOrMoreBehind: 1 },
            furthestBehind: [{ name: "<b>Ade</b>", invoices: 2, owed: 10000 }],
        };

        expect(briefingLines(facts)).toHaveLength(5);
        const html = briefingHtml(facts, "Confirm the two transfers first.", "https://example.test/admin");
        expect(html).toContain("Confirm the two transfers first.");
        expect(html).toContain("&lt;b&gt;Ade&lt;/b&gt;");
    });
});
