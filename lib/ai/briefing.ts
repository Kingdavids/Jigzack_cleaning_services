import type { SupabaseClient } from "@supabase/supabase-js";
import { askClaude } from "@/lib/ai/claude";
import { naira } from "@/lib/customer/billing";
import { balanceOf } from "@/lib/billing/balance";
import { billToOf, personKey } from "@/lib/billing/billTo";
import { TIMEZONE } from "@/lib/config/business";
import { escapeHtml } from "@/lib/send-email";

// The daily briefing for the people who run the business. The figures are
// worked out here; the AI only turns them into a few sentences, and is sent
// counts and amounts, never anyone's name.

export type BriefingFacts = {
    day: string;
    yesterday: { pickups: number; notMarkedByDriver: number; collected: number };
    today: { pickups: number; withoutDriver: number };
    waiting: {
        transfersToConfirm: number;
        registrationFeesToConfirm: number;
        signups: number;
        expenses: number;
        expensesTotal: number;
        unreadMessages: number;
    };
    money: { owed: number; accountsOwing: number; accountsTwoOrMoreBehind: number };
    // Shown to the admin under the summary. Never sent to the AI.
    furthestBehind: { name: string; invoices: number; owed: number }[];
};

export type TaskForBriefing = { status: string | null; scheduled_date: string | null; completed_at: string | null; employee_id: string | null };

// Past pickups are marked serviced automatically, always stamped 5pm Lagos
// time, so that stamp means no driver ever marked it done.
export function markedByDriver(task: TaskForBriefing) {
    if (task.status !== "completed" || !task.completed_at || !task.scheduled_date) return false;

    return new Date(task.completed_at).getTime() !== Date.parse(`${task.scheduled_date}T17:00:00+01:00`);
}

export function pickupCounts(tasks: TaskForBriefing[], yesterday: string, today: string) {
    const on = (day: string) => tasks.filter((t) => t.scheduled_date === day && t.status !== "declined");

    return {
        yesterday: { pickups: on(yesterday).length, notMarkedByDriver: on(yesterday).filter((t) => !markedByDriver(t)).length },
        today: { pickups: on(today).length, withoutDriver: on(today).filter((t) => !t.employee_id && t.status !== "completed").length },
    };
}

export type InvoiceForBriefing = { key: string; name: string; balance: number; month?: string | null };

export function owedSummary(invoices: InvoiceForBriefing[]) {
    // Invoices arrive oldest first, so the first month seen is the oldest owed.
    const accounts = new Map<string, { name: string; invoices: number; owed: number; since: string | null }>();

    for (const invoice of invoices) {
        if (invoice.balance <= 0) continue;

        const account = accounts.get(invoice.key) ?? { name: invoice.name, invoices: 0, owed: 0, since: invoice.month ?? null };
        account.invoices += 1;
        account.owed += invoice.balance;
        accounts.set(invoice.key, account);
    }

    const all = [...accounts.values()].sort((a, b) => b.owed - a.owed);
    const behind = all.filter((a) => a.invoices >= 2);

    return {
        money: { owed: all.reduce((sum, a) => sum + a.owed, 0), accountsOwing: all.length, accountsTwoOrMoreBehind: behind.length },
        furthestBehind: behind.slice(0, 5).map(({ name, invoices, owed }) => ({ name, invoices, owed })),
        accounts: all,
    };
}

export const lagosDate = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: TIMEZONE });

type UnpaidRow = Parameters<typeof balanceOf>[0] & {
    id: string;
    customer_id: string | null;
    invoice_month?: string | null;
    created_at: string;
    transfer_reported_at?: string | null;
    customer: { full_name: string | null } | null;
    bill_to?: unknown;
};

// Every invoice not yet paid, oldest first. The database hands out at most
// 1000 rows at a time, so it is read in pages.
export async function loadUnpaid(supabase: SupabaseClient) {
    const rows: UnpaidRow[] = [];

    for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
            .from("payments")
            .select("*, customer:profiles!payments_customer_id_fkey(full_name)")
            .neq("status", "paid")
            .order("created_at", { ascending: true })
            .order("id")
            .range(from, from + 999);

        if (error) throw new Error(`Unpaid invoices: ${error.message}`);

        rows.push(...((data ?? []) as unknown as UnpaidRow[]));
        if ((data?.length ?? 0) < 1000) break;
    }

    return rows.map((row) => {
        const billTo = billToOf(row as never);

        return {
            key: row.customer_id ?? (billTo ? personKey(billTo) : row.id),
            name: row.customer?.full_name ?? billTo?.full_name ?? "Unknown customer",
            balance: balanceOf(row),
            month: row.invoice_month ?? row.created_at.slice(0, 10),
            transferReportedAt: row.transfer_reported_at ?? null,
        };
    });
}

export async function loadBriefing(supabase: SupabaseClient, now = new Date()): Promise<BriefingFacts> {
    const today = lagosDate(now);
    const yesterday = lagosDate(new Date(now.getTime() - 86_400_000));
    const from = `${yesterday}T00:00:00+01:00`;
    const to = `${today}T00:00:00+01:00`;

    const [tasks, unpaid, installments, advances, fees, signups, expenses, admins] = await Promise.all([
        supabase.from("tasks").select("status, scheduled_date, completed_at, employee_id").in("scheduled_date", [yesterday, today]),
        loadUnpaid(supabase),
        supabase.from("payment_installments").select("amount").gte("paid_at", from).lt("paid_at", to),
        supabase.from("prepayments").select("amount").gte("paid_at", from).lt("paid_at", to),
        supabase.from("customers").select("id", { count: "exact", head: true }).not("registration_fee_submitted_at", "is", null).eq("registration_fee_paid", false),
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "pending").in("role", ["customer", "employee"]),
        supabase.from("expenses").select("amount").eq("status", "submitted"),
        supabase.from("profiles").select("id").eq("role", "admin").eq("status", "approved"),
    ]);

    // Without pickups or invoices the briefing would be wrong, not just short.
    if (tasks.error) throw new Error(`Briefing tasks: ${tasks.error.message}`);

    const adminIds = (admins.data ?? []).map((a) => a.id as string);
    const unread = adminIds.length
        ? (await supabase.from("messages").select("id, group_id").in("to_profile_id", adminIds).is("read_at", null)).data ?? []
        : [];

    const owed = owedSummary(unpaid);

    const sum = (list: { amount: number | string }[] | null) => (list ?? []).reduce((total, item) => total + Number(item.amount ?? 0), 0);
    const counts = pickupCounts((tasks.data ?? []) as TaskForBriefing[], yesterday, today);

    return {
        day: today,
        yesterday: { ...counts.yesterday, collected: sum(installments.data) + sum(advances.data) },
        today: counts.today,
        waiting: {
            transfersToConfirm: unpaid.filter((invoice) => invoice.transferReportedAt).length,
            registrationFeesToConfirm: fees.count ?? 0,
            signups: signups.count ?? 0,
            expenses: (expenses.data ?? []).length,
            expensesTotal: sum(expenses.data),
            unreadMessages: new Set(unread.map((m) => (m.group_id as string | null) ?? (m.id as string))).size,
        },
        money: owed.money,
        furthestBehind: owed.furthestBehind,
    };
}

// The figures as plain lines, for the email and the dashboard.
export function briefingLines(facts: BriefingFacts) {
    const { yesterday, today, waiting, money } = facts;

    return [
        `Yesterday: ${yesterday.pickups} pickups, ${yesterday.notMarkedByDriver} not marked done by a driver. ${naira(yesterday.collected)} collected.`,
        `Today: ${today.pickups} pickups, ${today.withoutDriver} without a driver.`,
        `To confirm: ${waiting.transfersToConfirm} invoice transfers, ${waiting.registrationFeesToConfirm} registration fees.`,
        `Waiting: ${waiting.signups} sign-ups, ${waiting.expenses} staff expenses (${naira(waiting.expensesTotal)}), ${waiting.unreadMessages} unread messages.`,
        `Owed: ${naira(money.owed)} by ${money.accountsOwing} accounts, ${money.accountsTwoOrMoreBehind} of them two or more invoices behind.`,
    ];
}

// The briefing as a phone message.
export function briefingText(facts: BriefingFacts, summary: string | null) {
    const behind = facts.furthestBehind.map((a) => `- ${a.name}: ${naira(a.owed)} over ${a.invoices} invoices`);

    return [
        `Daily briefing, ${facts.day}`,
        summary,
        briefingLines(facts).join("\n"),
        behind.length ? ["Furthest behind:", ...behind].join("\n") : null,
    ]
        .filter(Boolean)
        .join("\n\n");
}

const SYSTEM = `You write the morning briefing for the people who run a waste collection company in Nigeria.
You are given today's figures as JSON. Write 3 to 6 short sentences in plain English: what needs doing first, then how yesterday went.
Use only the figures given. Do not invent anything, guess at causes or add general advice. Leave out whatever is zero.
A pickup "not marked by a driver" may still have been done; say it was not marked, not that it was missed.
No greeting, no sign-off, no headings, no lists.`;

export function writeSummary(facts: BriefingFacts) {
    // Everything except the names.
    const { day, yesterday, today, waiting, money } = facts;

    return askClaude({ system: SYSTEM, content: JSON.stringify({ day, yesterday, today, waiting, money, currency: "NGN" }) });
}

export function briefingHtml(facts: BriefingFacts, summary: string | null, link: string) {
    const behind = facts.furthestBehind.map((a) => `<li>${escapeHtml(a.name)}: ${naira(a.owed)} over ${a.invoices} invoices</li>`).join("");

    return [
        summary ? `<p>${escapeHtml(summary).replace(/\n+/g, "</p><p>")}</p>` : "",
        `<ul>${briefingLines(facts).map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`,
        behind ? `<p><strong>Furthest behind</strong></p><ul>${behind}</ul>` : "",
        `<p><a href="${escapeHtml(link)}">Open the dashboard</a></p>`,
    ].join("");
}
