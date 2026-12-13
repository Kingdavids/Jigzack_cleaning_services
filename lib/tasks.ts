import type { SupabaseClient } from "@supabase/supabase-js";
import { TIMEZONE } from "@/lib/config/business";

// Pickups are dated in Lagos time, so "today" has to be too.
export const todayLagos = () => new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE });

export const isPastDate = (date: string | null | undefined) => Boolean(date) && (date as string) < todayLagos();

// What to call a task's state to people. "pending" with someone on it is
// "assigned", and a finished pickup is "serviced".
export function taskDisplayStatus(status: string | null | undefined, hasEmployee: boolean, enRoute = false) {
    const value = (status ?? "pending").toLowerCase();

    if (value === "pending" && enRoute) return "on_the_way";
    if (value === "pending" && hasEmployee) return "assigned";
    if (value === "completed") return "serviced";

    return value.replace(" ", "_");
}

// The day after a pickup's date, or tomorrow when that date has already gone.
export function nextPickupDay(date: string) {
    const today = todayLagos();
    const next = new Date(`${date < today ? today : date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return next.toISOString().slice(0, 10);
}

export type MoveTaskResult = { success: boolean; error?: string; message?: string };

// Pushes a pickup that has not started to the next day. Who may do it is
// decided by the caller and the database (admins, or the lead and crew). The
// date is matched as well, so a double tap only moves it once. The database
// tells the customer and the lead that the date changed.
export async function moveTaskToNextDay(supabase: SupabaseClient, taskId: string): Promise<MoveTaskResult> {
    if (!taskId) return { success: false, error: "Missing task." };

    const { data: task } = await supabase.from("tasks").select("status, scheduled_date").eq("id", taskId).maybeSingle();

    if (!task) return { success: false, error: "Could not find that task." };
    if (task.status !== "pending") return { success: false, error: "Only a pickup that has not started can be moved." };
    if (!task.scheduled_date) return { success: false, error: "This pickup has no date yet." };

    const next = nextPickupDay(task.scheduled_date);

    const { data, error } = await supabase
        .from("tasks")
        .update({ scheduled_date: next })
        .eq("id", taskId)
        .eq("status", "pending")
        .eq("scheduled_date", task.scheduled_date)
        .select("id");

    if (error) {
        console.error("moveTaskToNextDay error:", error.code, error.message);
        if (error.code === "23505") return { success: false, error: "This customer already has a pickup on the next day." };
        return { success: false, error: "Could not move this pickup. Please try again." };
    }

    if (!data || data.length === 0) return { success: false, error: "This pickup has already changed. Refresh and try again." };

    const label = new Date(`${next}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

    return { success: true, message: `Moved to ${label}. The customer has been told.` };
}

export type TeamMember = { task_id: string; employee_id: string; full_name: string | null; is_lead: boolean };

// The names of everyone on each task, lead first. Empty (not an error) before
// the crew SQL has been run.
export async function loadTaskTeams(supabase: SupabaseClient, taskIds: string[]) {
    const teams = new Map<string, TeamMember[]>();

    if (taskIds.length === 0) return teams;

    const { data, error } = await supabase.rpc("task_team", { p_task_ids: taskIds });

    if (error) return teams;

    for (const member of (data ?? []) as TeamMember[]) {
        teams.set(member.task_id, [...(teams.get(member.task_id) ?? []), member]);
    }

    return teams;
}

export type TaskCustomer = {
    task_id: string;
    customer_profile_id: string;
    full_name: string | null;
    phone: string | null;
    whatsapp_number: string | null;
    address: string | null;
    landmark: string | null;
    lga: string | null;
    state: string | null;
    property_type: string | null;
    waste_type: string | null;
    preferred_pickup_frequency: string | null;
    special_notes: string | null;
    can_message: boolean;
};

// Who each task is for and how to reach them. Empty (not an error) before the
// employee-task-customers SQL has been run.
export async function loadTaskCustomers(supabase: SupabaseClient, taskIds: string[]) {
    const customers = new Map<string, TaskCustomer>();

    if (taskIds.length === 0) return customers;

    const { data, error } = await supabase.rpc("task_customer_details", { p_task_ids: taskIds });

    if (error) return customers;

    for (const row of (data ?? []) as TaskCustomer[]) {
        customers.set(row.task_id, row);
    }

    return customers;
}

// "Ada", "Ada and Bola", "Ada, Bola and Chi".
export function teamNames(team: TeamMember[] | undefined) {
    const names = (team ?? []).map((m) => m.full_name ?? "Staff");

    if (names.length <= 1) return names[0] ?? "";

    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export type AssignableTask = { id: string; status: string | null; employee_id: string | null; scheduled_date: string | null };

// Of the pickups ticked for a bulk assignment, the ones that can take a driver
// and a count of why the others can't. Only a pickup that has not started, has
// nobody on it and is dated today or later (or not dated yet) is touched, so a
// bulk action never changes someone's existing assignment or marks an old
// pickup serviced by accident.
export function splitAssignable(tasks: AssignableTask[], today: string) {
    const ids: string[] = [];
    const skipped = { assigned: 0, started: 0, past: 0 };

    for (const task of tasks) {
        if ((task.status ?? "pending") !== "pending") skipped.started += 1;
        else if (task.employee_id) skipped.assigned += 1;
        else if (task.scheduled_date && task.scheduled_date < today) skipped.past += 1;
        else ids.push(task.id);
    }

    return { ids, skipped };
}

export type RouteTask = {
    id: string;
    title: string;
    status: string | null;
    scheduled_date: string | null;
    en_route_at?: string | null;
    route_order?: number | null;
    created_at?: string | null;
};

const BIG = 1_000_000_000;

// The order an employee does the day in: the position they set (by skipping a
// stop), then the order the pickups were assigned in.
const byRoute = (a: RouteTask, b: RouteTask) =>
    (a.route_order ?? BIG) - (b.route_order ?? BIG) || (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.id.localeCompare(b.id);

// An employee's day as a short workflow: the stop they are at now, the one they
// are heading to, the one that is next, and what comes after. Only pickups
// dated today are on the route.
export function buildRoute<T extends RouteTask>(tasks: T[], today: string) {
    const todays = tasks.filter((t) => t.scheduled_date === today);
    const open = todays.filter((t) => (t.status ?? "pending") !== "completed" && t.status !== "declined");
    const waiting = open.filter((t) => (t.status ?? "pending") === "pending");
    const onTheWay = waiting.find((t) => t.en_route_at) ?? null;
    const queue = waiting.filter((t) => !t.en_route_at).sort(byRoute);

    return {
        serving: open.find((t) => t.status === "in progress") ?? null,
        onTheWay,
        next: queue[0] ?? null,
        later: queue.slice(1),
        doneToday: todays.filter((t) => t.status === "completed").length,
    };
}

// The queue with one stop moved to the end, for "skip for now".
export function skipToEnd(ids: string[], id: string) {
    return ids.includes(id) ? [...ids.filter((x) => x !== id), id] : ids;
}

// A stop as the route card shows it.
// canBeTold is false when no customer account is linked, so no alert can go out.
export type RouteStop = { id: string; title: string; name: string; address: string; landmark: string | null; phone: string | null; canBeTold: boolean };

export function routeStop(task: { id: string; title: string }, customer: TaskCustomer | undefined): RouteStop {
    return {
        id: task.id,
        title: task.title,
        name: customer ? customer.full_name?.trim() || "the customer" : task.title,
        address: [customer?.address, customer?.lga].filter(Boolean).join(", "),
        landmark: customer?.landmark ?? null,
        phone: customer?.phone ?? customer?.whatsapp_number ?? null,
        canBeTold: Boolean(customer),
    };
}

export type RouteView = {
    serving: RouteStop | null;
    onTheWay: RouteStop | null;
    next: RouteStop | null;
    later: RouteStop[];
    doneToday: number;
};

// Today's route for the signed-in employee, ready for the card. Only today's
// pickups are read, so a long history can't push them past the database's row
// limit. Null until supabase/on-the-way-2026-10.sql has been run.
export async function loadTodayRoute(supabase: SupabaseClient): Promise<RouteView | null> {
    const today = todayLagos();
    const { data, error } = await supabase
        .from("tasks")
        .select("id, title, status, scheduled_date, en_route_at, route_order, created_at")
        .eq("scheduled_date", today);

    if (error) {
        if (!/en_route_at|route_order/.test(error.message)) console.error("loadTodayRoute error:", error.message);
        return null;
    }

    const route = buildRoute((data ?? []) as RouteTask[], today);
    const shown = [route.serving, route.onTheWay, route.next, ...route.later].filter((t): t is RouteTask => Boolean(t));
    const customers = await loadTaskCustomers(supabase, shown.map((t) => t.id));
    const stop = (task: RouteTask) => routeStop(task, customers.get(task.id));

    return {
        serving: route.serving && stop(route.serving),
        onTheWay: route.onTheWay && stop(route.onTheWay),
        next: route.next && stop(route.next),
        later: route.later.map(stop),
        doneToday: route.doneToday,
    };
}
