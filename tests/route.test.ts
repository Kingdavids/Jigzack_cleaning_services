import { describe, expect, it } from "vitest";
import { buildRoute, routeStop, skipToEnd, taskDisplayStatus } from "@/lib/tasks";

const today = "2026-10-14";

const task = (id: string, over: Partial<Parameters<typeof buildRoute>[0][number]> = {}) => ({
    id,
    title: `Pickup ${id}`,
    status: "pending" as string | null,
    scheduled_date: today as string | null,
    en_route_at: null as string | null,
    route_order: null as number | null,
    created_at: `2026-10-0${id.charCodeAt(0) - 96}T08:00:00Z`,
    ...over,
});

describe("an employee's route for the day", () => {
    it("follows the order the pickups were assigned in, only for today", () => {
        const route = buildRoute([task("b"), task("a"), task("c"), task("d", { scheduled_date: "2026-10-15" })], today);

        expect(route.next?.id).toBe("a");
        expect(route.later.map((t) => t.id)).toEqual(["b", "c"]);
    });

    it("puts a stop the employee moved after the ones they did not", () => {
        const route = buildRoute([task("a", { route_order: 2 }), task("b", { route_order: 0 }), task("c", { route_order: 1 })], today);

        expect([route.next?.id, ...route.later.map((t) => t.id)]).toEqual(["b", "c", "a"]);
    });

    it("shows the stop being served and the one on the way apart from the queue", () => {
        const route = buildRoute([task("a", { status: "in progress" }), task("b", { en_route_at: "2026-10-14T09:00:00Z" }), task("c"), task("d")], today);

        expect(route.serving?.id).toBe("a");
        expect(route.onTheWay?.id).toBe("b");
        expect(route.next?.id).toBe("c");
        expect(route.later.map((t) => t.id)).toEqual(["d"]);
    });

    it("counts what is done today and leaves finished or declined work out", () => {
        const route = buildRoute([task("a", { status: "completed" }), task("b", { status: "completed" }), task("c", { status: "declined" }), task("d")], today);

        expect(route.doneToday).toBe(2);
        expect(route.next?.id).toBe("d");
    });

    it("moves a skipped stop to the end", () => {
        expect(skipToEnd(["a", "b", "c"], "a")).toEqual(["b", "c", "a"]);
        expect(skipToEnd(["a", "b", "c"], "c")).toEqual(["a", "b", "c"]);
        expect(skipToEnd(["a", "b"], "z")).toEqual(["a", "b"]);
    });

    it("describes a stop for the card", () => {
        const stop = routeStop({ id: "t", title: "Pickup" }, {
            task_id: "t",
            customer_profile_id: "p",
            full_name: " Mrs Ade ",
            phone: "0803 111 2222",
            whatsapp_number: null,
            address: "12 Allen Ave",
            landmark: "Total filling station",
            lga: "Ikeja",
            state: "Lagos",
            property_type: null,
            waste_type: null,
            preferred_pickup_frequency: null,
            special_notes: null,
            can_message: true,
        });

        expect(stop).toMatchObject({ name: "Mrs Ade", address: "12 Allen Ave, Ikeja", landmark: "Total filling station", phone: "0803 111 2222", canBeTold: true });
        // With no customer account the pickup goes by its own name.
        expect(routeStop({ id: "t", title: "Market skip" }, undefined)).toMatchObject({ name: "Market skip", canBeTold: false });
    });

    it("calls a pending pickup that has been set off for 'on the way'", () => {
        expect(taskDisplayStatus("pending", true, true)).toBe("on_the_way");
        expect(taskDisplayStatus("pending", true, false)).toBe("assigned");
        expect(taskDisplayStatus("in progress", true, true)).toBe("in_progress");
    });
});
