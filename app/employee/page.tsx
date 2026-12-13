import { requireDashboardAccess } from "@/lib/dashboard/requireDashboardAccess";
import { Truck, ClipboardList, CheckCircle2, AlertTriangle } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import StatCard from "@/components/dashboard/StatCard";
import TodayRoute from "@/components/dashboard/TodayRoute";
import LiveRefresh from "@/components/dashboard/LiveRefresh";
import { loadTodayRoute } from "@/lib/tasks";

type TaskRow = {
    status: string | null;
    priority: string | null;
};

export default async function EmployeePage() {
    const { profile, supabase, unreadCount } = await requireDashboardAccess("employee");

    // The database returns only the tasks this person is on, as lead or as crew.
    const { data: taskData } = await supabase.from("tasks").select("status, priority");

    const tasks: TaskRow[] = taskData ?? [];

    const completed = tasks.filter((t) => (t.status ?? "").toLowerCase() === "completed").length;
    const pending = tasks.filter((t) => (t.status ?? "").toLowerCase() !== "completed").length;
    const highPriority = tasks.filter((t) => (t.priority ?? "").toLowerCase() === "high").length;
    const route = await loadTodayRoute(supabase);
    const firstName = (profile.full_name ?? "").trim().split(/\s+/)[0] || "there";

    return (
        <DashboardShell
            role="employee"
            profileId={profile.id}
            title={profile.full_name?.trim() || "Employee Dashboard"}
            subtitle={`Welcome back, ${firstName}. Track pickups, upload photos, and stay in touch with admin.`}
            unreadCount={unreadCount}
        >
            <LiveRefresh tables={["tasks"]} />
            {route && (
                <div className="mb-6">
                    <TodayRoute route={route} />
                </div>
            )}

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    icon={Truck}
                    label="Assigned Pickups"
                    value={String(tasks.length)}
                    helper="Total assigned tasks"
                    href="/employee/tasks"
                />
                <StatCard
                    icon={ClipboardList}
                    label="Pending Jobs"
                    value={String(pending)}
                    helper="Includes scheduled and active"
                    href="/employee/tasks?show=pending"
                />
                <StatCard
                    icon={CheckCircle2}
                    label="Completed"
                    value={String(completed)}
                    helper="Finished service tasks"
                    href="/employee/tasks?show=completed"
                />
                <StatCard
                    icon={AlertTriangle}
                    label="High Priority"
                    value={String(highPriority)}
                    helper="Urgent work orders"
                    href="/employee/tasks?show=high"
                />
            </div>
        </DashboardShell>
    );
}
