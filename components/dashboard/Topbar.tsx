'use client';

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, LogOut, Menu } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { toast } from "sonner";
import { createClient } from "@/utils/supabase/client";
import { playNotificationSound } from "@/lib/notification-sound";
import type { UserRole } from "@/lib/dashboard-types";
import { LEVEL_LABEL, useViewer } from "@/components/dashboard/ViewerContext";
import NotificationBell from "@/components/dashboard/NotificationBell";
import { FestiveLights } from "@/components/christmas/Christmas";
import AccountMenu from "@/components/dashboard/AccountMenu";
import DashboardSearch from "@/components/dashboard/DashboardSearch";
import QuickActions from "@/components/dashboard/QuickActions";
import type { RealtimeChannel } from "@supabase/supabase-js";

export default function Topbar({
                                   title,
                                   subtitle,
                                   unreadCount: initialUnreadCount = 0,
                                   role,
                                   profileId,
                                   onOpenMenu,
                               }: {
    title: string;
    subtitle: string;
    unreadCount?: number;
    role: UserRole;
    profileId: string;
    onOpenMenu: () => void;
}) {
    const router = useRouter();
    const viewer = useViewer();
    // The bell reads the notifications table. Until that SQL has been run it is
    // not there, and the older message-only alerts below keep working instead.
    const [legacy, setLegacy] = useState(false);
    const useLegacy = useCallback(() => setLegacy(true), []);
    const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
    const [justArrived, setJustArrived] = useState(false);
    const arrivedTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setUnreadCount(initialUnreadCount);
    }, [initialUnreadCount]);

    // Keeps the bell badge live across every dashboard page, not just the
    // messages page itself, and surfaces a toast + a brief bell-ring + a
    // sound cue -- a quiet number changing in the corner is too easy to miss.
    useEffect(() => {
        if (!legacy) return;

        const supabase = createClient();
        const channels: RealtimeChannel[] = [];

        // A multi-photo upload inserts one row per photo. Announce the first and
        // stay quiet for the rest of that burst instead of toasting + chiming
        // once per image.
        const recentUploadAlerts = new Map<string, number>();
        const shouldAnnounceUpload = (upload: { photo_type: string; task_title: string | null }) => {
            const key = `${upload.task_title ?? ""}:${upload.photo_type}`;
            const now = Date.now();
            const last = recentUploadAlerts.get(key) ?? 0;
            recentUploadAlerts.set(key, now);
            return now - last > 8000;
        };

        const announce = () => {
            setJustArrived(true);
            if (arrivedTimeout.current) clearTimeout(arrivedTimeout.current);
            arrivedTimeout.current = setTimeout(() => setJustArrived(false), 1600);
            playNotificationSound();
        };

        const messagesChannel = supabase
            .channel(`unread-badge-${profileId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "messages", filter: `to_profile_id=eq.${profileId}` },
                async (payload) => {
                    setUnreadCount((c) => c + 1);
                    announce();

                    const newMessage = payload.new as { subject: string; from_profile_id: string };
                    const { data: sender } = await supabase
                        .from("profiles")
                        .select("full_name")
                        .eq("id", newMessage.from_profile_id)
                        .single();

                    toast.message(`New message from ${sender?.full_name ?? "someone"}`, {
                        description: newMessage.subject,
                        action: {
                            label: "View",
                            onClick: () => router.push(`/${role}/messages`),
                        },
                    });
                }
            )
            .on(
                "postgres_changes",
                { event: "UPDATE", schema: "public", table: "messages", filter: `to_profile_id=eq.${profileId}` },
                (payload) => {
                    if ((payload.new as { read_at: string | null }).read_at) {
                        setUnreadCount((c) => Math.max(0, c - 1));
                    }
                }
            )
            .subscribe();

        channels.push(messagesChannel);

        if (role === "employee") {
            const tasksChannel = supabase
                .channel(`task-assign-${profileId}`)
                .on(
                    "postgres_changes",
                    { event: "INSERT", schema: "public", table: "tasks", filter: `employee_id=eq.${profileId}` },
                    (payload) => {
                        announce();
                        const task = payload.new as { title: string };
                        toast.message("New task assigned", {
                            description: task.title,
                            action: { label: "View", onClick: () => router.push("/employee/tasks") },
                        });
                    }
                )
                .subscribe();
            channels.push(tasksChannel);
        }

        if (role === "customer") {
            const uploadsChannel = supabase
                .channel(`uploads-${profileId}`)
                .on(
                    "postgres_changes",
                    { event: "INSERT", schema: "public", table: "uploads", filter: `customer_id=eq.${profileId}` },
                    (payload) => {
                        const upload = payload.new as { photo_type: string; task_title: string | null };
                        if (!shouldAnnounceUpload(upload)) return;
                        announce();
                        toast.message(`New ${upload.photo_type} photos uploaded`, {
                            description: upload.task_title ?? undefined,
                            action: { label: "View", onClick: () => router.push("/customer/schedule") },
                        });
                    }
                )
                .on(
                    "postgres_changes",
                    { event: "UPDATE", schema: "public", table: "tasks", filter: `customer_id=eq.${profileId}` },
                    (payload) => {
                        const task = payload.new as { title: string; status: string };
                        if (task.status !== "in progress" && task.status !== "completed") return;
                        announce();
                        toast.message(`Task ${task.status}`, {
                            description: task.title,
                            action: { label: "View", onClick: () => router.push("/customer/schedule") },
                        });
                    }
                )
                .subscribe();
            channels.push(uploadsChannel);
        }

        if (role === "admin") {
            const adminChannel = supabase
                .channel(`admin-activity-${profileId}`)
                .on(
                    "postgres_changes",
                    { event: "INSERT", schema: "public", table: "profiles", filter: `status=eq.pending` },
                    (payload) => {
                        announce();
                        const signup = payload.new as { full_name: string | null; role: string };
                        toast.message("New signup awaiting approval", {
                            description: signup.full_name ? `${signup.full_name} (${signup.role})` : signup.role,
                            action: { label: "Review", onClick: () => router.push("/admin/approvals") },
                        });
                    }
                )
                .on(
                    "postgres_changes",
                    { event: "INSERT", schema: "public", table: "uploads" },
                    (payload) => {
                        const upload = payload.new as { photo_type: string; task_title: string | null };
                        if (!shouldAnnounceUpload(upload)) return;
                        announce();
                        toast.message(`New ${upload.photo_type} photos uploaded`, {
                            description: upload.task_title ?? undefined,
                            action: { label: "View", onClick: () => router.push("/admin/uploads") },
                        });
                    }
                )
                .subscribe();
            channels.push(adminChannel);
        }

        return () => {
            channels.forEach((c) => supabase.removeChannel(c));
            if (arrivedTimeout.current) clearTimeout(arrivedTimeout.current);
        };
    }, [profileId, role, router, legacy]);

    // Customers and admins have the bottom tab bar on phones, so their header
    // needs no menu button.
    const hasTabBar = role !== "employee";
    // Admins have more buttons, so their words need a wider screen.
    const wide = role === "admin";

    const handleLogout = async () => {
        const supabase = createClient();
        await supabase.auth.signOut();
        router.push("/auth");
        router.refresh();
    };

    return (
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0a0a0b]/90 backdrop-blur">
            <FestiveLights />
            <div className="px-4 py-4 md:px-6 lg:px-8">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        {!hasTabBar && (
                            <button
                                type="button"
                                onClick={onOpenMenu}
                                aria-label="Open menu"
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/80 transition hover:bg-white/10 lg:hidden max-sm:h-10 max-sm:w-10 max-sm:rounded-full max-sm:border-0 max-sm:bg-transparent"
                            >
                                <Menu size={20} strokeWidth={1.8} />
                            </button>
                        )}

                        <div>
                            <h1 className="text-xl font-bold tracking-tight md:text-2xl">
                                {title}
                                <span className="text-amber-300">.</span>
                            </h1>
                            <p className="mt-0.5 hidden text-sm text-white/50 sm:block">{subtitle}</p>
                        </div>
                    </div>

                    {/* One rounded strip on a phone; separate buttons where there is room. */}
                    <div
                        className={`flex shrink-0 items-center gap-2 max-sm:gap-0.5 max-sm:rounded-full max-sm:border max-sm:border-white/10 max-sm:bg-white/[0.04] max-sm:p-1 ${wide ? "xl:gap-3" : "sm:gap-3"}`}
                    >
                        {/* View-only supervisors can't start anything. */}
                        {role === "admin" && viewer.level && viewer.level !== "supervisor" && <QuickActions />}

                        {role === "admin" && <DashboardSearch />}

                        {viewer.level && viewer.name && (
                            <div title={viewer.name} className="flex min-w-0 items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 py-1.5 pl-1.5 pr-1.5 max-sm:hidden xl:pr-3">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-xs font-bold text-black">
                                    {viewer.name
                                        .split(/\s+/)
                                        .filter(Boolean)
                                        .slice(0, 2)
                                        .map((part) => part[0]?.toUpperCase())
                                        .join("")}
                                </span>
                                <span className="hidden min-w-0 leading-tight xl:block">
                                    <span className="block max-w-[9rem] truncate text-sm font-semibold text-white">{viewer.name}</span>
                                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                                        {LEVEL_LABEL[viewer.level]}
                                    </span>
                                </span>
                            </div>
                        )}

                        <ThemeToggle className="h-11 w-11 shrink-0 max-sm:hidden" />

                        {!legacy && <NotificationBell profileId={profileId} onUnavailable={useLegacy} />}

                        {legacy && (
                        <Link
                            href={`/${role}/messages`}
                            aria-label={unreadCount > 0 ? `${unreadCount} unread messages` : "Messages"}
                            className={`relative inline-flex h-11 w-11 items-center justify-center rounded-xl border text-white/80 transition hover:bg-white/10 hover:text-white max-sm:h-10 max-sm:w-10 max-sm:rounded-full max-sm:border-0 max-sm:bg-transparent ${
                                unreadCount > 0
                                    ? "border-amber-400/30 bg-amber-400/10"
                                    : "border-white/10 bg-white/5"
                            }`}
                        >
                            <Bell size={18} className={justArrived ? "bell-ring" : ""} />
                            {unreadCount > 0 && (
                                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 animate-pulse items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-bold text-black">
                                    {unreadCount > 9 ? "9+" : unreadCount}
                                </span>
                            )}
                        </Link>
                        )}

                        <button
                            onClick={handleLogout}
                            aria-label="Logout"
                            className={`inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-semibold text-white/80 transition hover:bg-white/10 hover:text-white max-sm:hidden ${wide ? "xl:px-4" : "sm:px-4"}`}
                        >
                            <LogOut size={16} />
                            <span className={`hidden ${wide ? "xl:inline" : "sm:inline"}`}>Logout</span>
                        </button>

                        <AccountMenu name={viewer.name} detail={viewer.level ? LEVEL_LABEL[viewer.level] : null} onLogout={handleLogout} />
                    </div>
                </div>
            </div>
        </header>
    );
}
