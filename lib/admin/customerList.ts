// The rules behind the customer list: what a search matches, who has gone without
// a pickup, and how the rows are ordered and grouped. Plain functions, so they
// can be tested.
import { phoneDigits } from "@/lib/admin/search";
import { TIMEZONE } from "@/lib/config/business";

export type ListCustomer = {
    id: string;
    profileId: string | null;
    name: string;
    email: string | null;
    phone: string | null;
    whatsapp: string | null;
    address: string | null;
    lga: string | null;
    accountCode: string | null;
    propertyCode: string | null;
    suspended: boolean;
    // Lives in a unit of someone else's estate, which is what gets the pickup.
    tenant: boolean;
    owed: number;
    // The day of their latest completed pickup, as yyyy-mm-dd.
    lastPickup: string | null;
    joined: string;
};

export const SHOW_OPTIONS = ["all", "owes", "waiting", "active", "suspended"] as const;
export type Show = (typeof SHOW_OPTIONS)[number];

export const SORT_OPTIONS = ["area", "name", "owed", "waiting"] as const;
export type Sort = (typeof SORT_OPTIONS)[number];

export const WAIT_DAYS = 14;

// Drivers don't mark pickups done consistently yet, so the list leaves pickup
// dates, their filter and their order out. Set to true once they do.
export const SHOW_PICKUPS: boolean = false;

// The day a completed pickup happened here, as yyyy-mm-dd: when it was marked
// done, or else the day it was booked for.
export const pickupDay = (task: { scheduled_date: string | null; completed_at: string | null }) =>
    task.completed_at ? new Date(task.completed_at).toLocaleDateString("en-CA", { timeZone: TIMEZONE }) : task.scheduled_date;

// The latest of several pickups, or null when none has a date.
export const latestPickup = (tasks: { scheduled_date: string | null; completed_at: string | null }[]) =>
    tasks.reduce<string | null>((latest, task) => {
        const day = pickupDay(task);
        return day && day > (latest ?? "") ? day : latest;
    }, null);

export const daysSince = (date: string, today: string) => Math.max(0, Math.round((Date.parse(today) - Date.parse(date.slice(0, 10))) / 86_400_000));

// No completed pickup for more than two weeks. Suspended customers aren't owed
// one, and someone who joined this fortnight hasn't had the chance yet.
export function noRecentPickup(customer: ListCustomer, today: string) {
    if (customer.suspended) return false;
    if (customer.lastPickup) return daysSince(customer.lastPickup, today) > WAIT_DAYS;
    return !customer.tenant && daysSince(customer.joined, today) > WAIT_DAYS;
}

export function matchesSearch(customer: ListCustomer, term: string) {
    const needle = term.trim().replace(/\s+/g, " ").toLowerCase();
    if (!needle) return true;

    const text = [customer.name, customer.email, customer.phone, customer.whatsapp, customer.address, customer.lga, customer.accountCode, customer.propertyCode];
    if (text.some((value) => value?.toLowerCase().includes(needle))) return true;

    // A number typed with +234 or spaces still finds one saved without them.
    const digits = phoneDigits(needle);
    return Boolean(digits && [customer.phone, customer.whatsapp].some((value) => value?.replace(/\D/g, "").includes(digits)));
}

export function matchesShow(customer: ListCustomer, show: Show, today: string) {
    if (show === "owes") return customer.owed > 0;
    if (show === "waiting") return noRecentPickup(customer, today);
    if (show === "active") return !customer.suspended;
    if (show === "suspended") return customer.suspended;
    return true;
}

export function sortCustomers<T extends ListCustomer>(customers: T[], sort: Sort): T[] {
    const byName = (a: T, b: T) => a.name.localeCompare(b.name);
    const sorted = [...customers].sort(byName);

    if (sort === "owed") return sorted.sort((a, b) => b.owed - a.owed);
    if (sort === "waiting") return sorted.sort((a, b) => (a.lastPickup ?? a.joined).slice(0, 10).localeCompare((b.lastPickup ?? b.joined).slice(0, 10)));
    return sorted;
}

// One group for each local government area, A to Z, with unknown ones last.
export function groupByArea<T extends ListCustomer>(customers: T[]) {
    const groups = new Map<string, { area: string; customers: T[]; owed: number }>();

    for (const customer of customers) {
        const area = customer.lga?.trim() ?? "";
        const group = groups.get(area.toLowerCase()) ?? { area: area || "No area saved", customers: [], owed: 0 };
        group.customers.push(customer);
        group.owed += customer.owed;
        groups.set(area.toLowerCase(), group);
    }

    return [...groups.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b))).map(([, group]) => group);
}

// Nigerian numbers in the international form WhatsApp links need. Returns null
// when the saved value can't be read as one number.
export function whatsappNumber(value: string | null) {
    const first = (value ?? "").split(/[,;/]/)[0].trim();
    const digits = first.replace(/\D/g, "");

    if (digits.length === 11 && digits.startsWith("0")) return `234${digits.slice(1)}`;
    if (digits.length === 13 && digits.startsWith("234")) return digits;
    if (digits.length === 10 && /^[789]/.test(digits)) return `234${digits}`;
    if (first.startsWith("+") && digits.length >= 10) return digits;
    return null;
}

export function callNumber(value: string | null) {
    const number = (value ?? "").split(/[,;/]/)[0].replace(/[^\d+]/g, "");
    return number.length >= 7 ? number : null;
}
