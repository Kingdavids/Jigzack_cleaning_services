import { describe, expect, it } from "vitest";
import { areaOf, areaTiles, callNumber, groupByArea, latestPickup, matchesSearch, matchesShow, noRecentPickup, sortCustomers, whatsappNumber, type ListCustomer } from "@/lib/admin/customerList";

const today = "2026-03-30";

const customer = (over: Partial<ListCustomer> = {}): ListCustomer => ({
    id: "1",
    profileId: "p1",
    name: "Sample Person",
    email: "sample@example.com",
    phone: "0803 123 4567",
    whatsapp: null,
    address: "4 Cedar Close",
    lga: "Ikeja",
    accountCode: "JZ-001",
    propertyCode: null,
    suspended: false,
    tenant: false,
    owed: 0,
    lastPickup: "2026-03-28",
    joined: "2026-01-01T00:00:00Z",
    ...over,
});

describe("customer list search", () => {
    it("matches name, address, account code and either way of typing a phone number", () => {
        for (const term of ["sample", "cedar", "jz-001", "+234 803 123 4567", "08031234567", ""]) {
            expect(matchesSearch(customer(), term), term).toBe(true);
        }
        expect(matchesSearch(customer(), "nobody")).toBe(false);
    });
});

describe("no recent pickup", () => {
    it("starts after 14 days", () => {
        expect(noRecentPickup(customer({ lastPickup: "2026-03-16" }), today)).toBe(false);
        expect(noRecentPickup(customer({ lastPickup: "2026-03-15" }), today)).toBe(true);
    });

    it("counts someone never picked up only once they have had two weeks", () => {
        expect(noRecentPickup(customer({ lastPickup: null }), today)).toBe(true);
        expect(noRecentPickup(customer({ lastPickup: null, joined: "2026-03-25T09:00:00Z" }), today)).toBe(false);
    });

    it("leaves out suspended customers and tenants with no pickups of their own", () => {
        expect(noRecentPickup(customer({ lastPickup: "2026-01-02", suspended: true }), today)).toBe(false);
        expect(noRecentPickup(customer({ lastPickup: null, tenant: true }), today)).toBe(false);
    });
});

describe("latest pickup", () => {
    it("uses the day it was marked done in Nigeria, or else the booked day", () => {
        expect(
            latestPickup([
                { scheduled_date: "2026-03-01", completed_at: null },
                // Just before midnight UTC is already the next day in Lagos.
                { scheduled_date: "2026-03-02", completed_at: "2026-03-09T23:30:00Z" },
                { scheduled_date: "2026-03-05", completed_at: null },
            ])
        ).toBe("2026-03-10");
        expect(latestPickup([])).toBeNull();
    });
});

describe("filters, order and areas", () => {
    const list = [
        customer({ id: "a", name: "Chidi", owed: 100, lga: "Lekki" }),
        customer({ id: "b", name: "Ada", owed: 500, lga: "", lastPickup: "2026-02-01" }),
        customer({ id: "c", name: "Bola", lga: "lekki ", suspended: true }),
    ];
    const ids = (rows: ListCustomer[]) => rows.map((row) => row.id);

    it("filters", () => {
        expect(ids(list.filter((c) => matchesShow(c, "owes", today)))).toEqual(["a", "b"]);
        expect(ids(list.filter((c) => matchesShow(c, "waiting", today)))).toEqual(["b"]);
        expect(ids(list.filter((c) => matchesShow(c, "suspended", today)))).toEqual(["c"]);
    });

    it("sorts", () => {
        expect(ids(sortCustomers(list, "name"))).toEqual(["b", "c", "a"]);
        expect(ids(sortCustomers(list, "owed"))).toEqual(["b", "a", "c"]);
        expect(ids(sortCustomers(list, "waiting"))[0]).toBe("b");
    });

    it("groups by area, ignoring case and spaces, with unknown areas last", () => {
        const groups = groupByArea(sortCustomers(list, "area"));
        expect(groups.map((g) => [g.area, ids(g.customers), g.owed])).toEqual([
            ["lekki", ["c", "a"], 100],
            ["No area saved", ["b"], 500],
        ]);
    });
});

describe("area tiles", () => {
    it("puts the busiest area first and the unknown one last, counting who owes", () => {
        const people = [
            customer({ id: "1", lga: "", owed: 5 }),
            customer({ id: "2", lga: "", owed: 5 }),
            customer({ id: "3", lga: "", owed: 5 }),
            customer({ id: "4", lga: "Apapa" }),
            customer({ id: "5", lga: "Ikeja", owed: 200 }),
            customer({ id: "6", lga: "ikeja ", owed: 0 }),
        ];

        expect(areaTiles(people).map((t) => [t.area, t.customers.length, t.owing, t.owed])).toEqual([
            ["Ikeja", 2, 1, 200],
            ["Apapa", 1, 0, 0],
            ["No area saved", 3, 3, 15],
        ]);
    });
});

describe("reading areas", () => {
    const area = (lga: string, address = "4 Cedar Close") => areaOf({ address, lga });

    it("puts the ways one local government is typed together", () => {
        const typed = ["Eti osa", "Eti-Osa", "Etiosa", "Eti  Osa", "Eti- Osa", "Eti oss", "Eti Osa East", "Eti Osa East LCDA", "Eti Osa East Local Council", "Eti-Osa local government"];
        expect(typed.map((value) => area(value))).toEqual(typed.map(() => "Eti-Osa"));
    });

    it("keeps other areas apart, as typed when not recognised", () => {
        expect([area("Epe"), area("Lagos Island"), area("lagos mainland"), area("  Mowe  Town "), area("")]).toEqual(["Epe", "Lagos Island", "Lagos Mainland", "Mowe Town", ""]);
    });

    it("lists by neighbourhood when the address names one, narrower first", () => {
        expect(area("Eti-Osa", "3 Sample Road, Okun-Ajah")).toBe("Okun Ajah");
        expect(area("Eti-Osa", "Badore Road, Ajah")).toBe("Badore");
        expect(area("Eti osa", "12 Sample Close, Ajah")).toBe("Ajah");
        expect(area("Ado-Badore", "1 Sample Street")).toBe("Badore");
        expect(area("Eti-Osa", "Adorable Plaza")).toBe("Eti-Osa");
    });
});

describe("phone links", () => {
    it("writes Nigerian numbers the way WhatsApp wants them", () => {
        expect(whatsappNumber("0803 123 4567")).toBe("2348031234567");
        expect(whatsappNumber("+234 803 123 4567")).toBe("2348031234567");
        expect(whatsappNumber("8031234567")).toBe("2348031234567");
        expect(whatsappNumber("08031234567 / 08051234567")).toBe("2348031234567");
        expect(whatsappNumber("call the gate")).toBeNull();
        expect(callNumber("0803-123-4567, 0805")).toBe("08031234567");
        expect(callNumber(null)).toBeNull();
    });
});
