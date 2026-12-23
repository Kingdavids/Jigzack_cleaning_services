import { TIMEZONE, TIMEZONE_OFFSET } from "@/lib/config/business";

// Turning "this week", "last month" or "November" in a message into dates, in
// Lagos time. Weeks run Monday to Sunday.

export type Period = {
    label: string;
    // First and last day included, as YYYY-MM-DD.
    fromDay: string;
    toDay: string;
    // The same as moments: from the first moment of fromDay up to, not including, the day after toDay.
    from: string;
    to: string;
    // Set when the period is one whole calendar month, spelled as invoices name it ("December 2026").
    month: string | null;
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const lagosDay = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: TIMEZONE });

export function addDays(day: string, days: number) {
    const date = new Date(`${day}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);

    return date.toISOString().slice(0, 10);
}

const monthName = (year: number, month: number) => `${MONTHS[month - 1][0].toUpperCase()}${MONTHS[month - 1].slice(1)} ${year}`;

function make(label: string, fromDay: string, toDay: string, month: string | null): Period {
    return { label, fromDay, toDay, from: `${fromDay}T00:00:00${TIMEZONE_OFFSET}`, to: `${addDays(toDay, 1)}T00:00:00${TIMEZONE_OFFSET}`, month };
}

function wholeMonth(year: number, month: number, today: string, label?: string) {
    const first = `${year}-${String(month).padStart(2, "0")}-01`;
    const last = addDays(`${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, "0")}-01`, -1);
    const name = monthName(year, month);
    // The month so far, when it is this month.
    const end = last > today ? today : last;

    return make(label ?? name, first, end, name);
}

export function parsePeriod(text: string, now = new Date()): Period {
    const words = text.toLowerCase();
    const today = lagosDay(now);
    const [year, month] = today.split("-").map(Number);

    if (/\byesterday\b/.test(words)) return make("Yesterday", addDays(today, -1), addDays(today, -1), null);

    if (/\blast week\b/.test(words) || /\bprevious week\b/.test(words)) {
        const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
        return make("Last week", addDays(monday, -7), addDays(monday, -1), null);
    }

    if (/\b(this week|week)\b/.test(words)) {
        const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
        return make("This week", monday, today, null);
    }

    if (/\btoday\b/.test(words)) return make("Today", today, today, null);

    if (/\blast month\b/.test(words) || /\bprevious month\b/.test(words)) {
        return wholeMonth(month === 1 ? year - 1 : year, month === 1 ? 12 : month - 1, today);
    }

    const named = words.match(new RegExp(`\\b(${MONTHS.join("|")})\\b(?:\\s+(\\d{4}))?`));
    if (named) {
        const wanted = MONTHS.indexOf(named[1]) + 1;
        const wantedYear = named[2] ? Number(named[2]) : wanted > month ? year - 1 : year;

        return wholeMonth(wantedYear, wanted, today);
    }

    return wholeMonth(year, month, today, "This month");
}

// Which period a message is about, for the dashboard-style summaries.
export const lagosToday = (now = new Date()) => lagosDay(now);
