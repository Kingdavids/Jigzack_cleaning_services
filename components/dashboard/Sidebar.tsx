'use client';

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
    LayoutDashboard,
    Users,
    ClipboardList,
    MessageSquare,
    CreditCard,
    Camera,
    UserCheck,
    Sparkles,
    Building2,
    UserPlus,
    CalendarDays,
    Receipt,
    ShieldCheck,
    History,
    Eye,
    X,
    type LucideIcon,
    Scale,
    Recycle,
    ChevronDown,
    Newspaper,
} from "lucide-react";
import { UserRole } from "@/lib/dashboard-types";
import { useViewer } from "@/components/dashboard/ViewerContext";
import { BUSINESS } from "@/lib/config/business";

type NavItem = { label: string; href: string; icon: LucideIcon };
// A group without a label sits at the top, always showing. "folded" starts closed.
type NavGroup = { label?: string; folded?: boolean; items: NavItem[] };

const navConfig: Record<UserRole, NavGroup[]> = {
    admin: [
        { items: [{ label: "Dashboard", href: "/admin", icon: LayoutDashboard }] },
        {
            label: "Work",
            items: [
                { label: "Tasks", href: "/admin/tasks", icon: ClipboardList },
                { label: "Uploads", href: "/admin/uploads", icon: Camera },
                { label: "Messages", href: "/admin/messages", icon: MessageSquare },
                { label: "News", href: "/admin/news", icon: Newspaper },
            ],
        },
        {
            label: "People",
            items: [
                { label: "Approvals", href: "/admin/approvals", icon: UserCheck },
                { label: "Customers", href: "/admin/customers", icon: Users },
                { label: "Estates", href: "/admin/estates", icon: Building2 },
                { label: "Employees", href: "/admin/employees", icon: UserPlus },
            ],
        },
        {
            label: "Money",
            items: [
                { label: "Payments", href: "/admin/payments", icon: CreditCard },
                { label: "Expenses", href: "/admin/expenses", icon: Receipt },
                { label: "Money in & out", href: "/admin/finance", icon: Scale },
                { label: "Recyclables", href: "/admin/recyclables", icon: Recycle },
            ],
        },
        {
            label: "Settings",
            folded: true,
            items: [
                { label: "Admins", href: "/admin/admins", icon: ShieldCheck },
                { label: "Activity", href: "/admin/activity", icon: History },
            ],
        },
    ],
    customer: [
        {
            items: [
                { label: "Dashboard", href: "/customer", icon: LayoutDashboard },
                { label: "Schedule", href: "/customer/schedule", icon: CalendarDays },
                { label: "Messages", href: "/customer/messages", icon: MessageSquare },
                { label: "Payments", href: "/customer/payments", icon: CreditCard },
            ],
        },
    ],
    employee: [
        {
            items: [
                { label: "Dashboard", href: "/employee", icon: LayoutDashboard },
                { label: "Assigned Tasks", href: "/employee/tasks", icon: ClipboardList },
                { label: "Uploads", href: "/employee/uploads", icon: Camera },
                { label: "Expenses", href: "/employee/expenses", icon: Receipt },
                { label: "Messages", href: "/employee/messages", icon: MessageSquare },
            ],
        },
    ],
};

// A page inside a section (one customer's profile) keeps that section lit. The
// three dashboards are only themselves, or they would be lit everywhere.
const isCurrent = (pathname: string | null, href: string) =>
    pathname === href || (href.split("/").length > 2 && Boolean(pathname?.startsWith(`${href}/`)));

// Which groups this person has opened or closed, remembered on this device.
const STORE = "jigzack.menu";

function readChoices(): Record<string, boolean> {
    try {
        return JSON.parse(window.localStorage.getItem(STORE) ?? "{}") ?? {};
    } catch {
        return {};
    }
}

function saveChoice(group: string, open: boolean) {
    try {
        window.localStorage.setItem(STORE, JSON.stringify({ ...readChoices(), [group]: open }));
    } catch {
        // Private windows can refuse; the menu still works.
    }
}

function NavLink({ item, pathname, count, onNavigate }: { item: NavItem; pathname: string | null; count: number; onNavigate?: () => void }) {
    const Icon = item.icon;

    return (
        <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                isCurrent(pathname, item.href) ? "bg-gradient-to-r from-violet-500/25 to-pink-500/15 text-violet-300" : "text-white/65 hover:bg-white/[0.06] hover:text-white"
            }`}
        >
            <Icon size={17} />
            <span className="font-medium">{item.label}</span>
            {count > 0 && <span className="ml-auto rounded-full bg-amber-400 px-1.5 text-xs font-bold text-black">{count}</span>}
        </Link>
    );
}

// A folding group of links. The one holding the page you are on is always open.
function NavSection({
    group,
    pathname,
    counts,
    onNavigate,
}: {
    group: NavGroup & { label: string };
    pathname: string | null;
    counts: Record<string, number>;
    onNavigate?: () => void;
}) {
    const box = useRef<HTMLDetailsElement>(null);
    const holdsCurrent = group.items.some((item) => isCurrent(pathname, item.href));
    const waiting = group.items.reduce((sum, item) => sum + (counts[item.href] ?? 0), 0);

    useEffect(() => {
        if (box.current) box.current.open = holdsCurrent || (readChoices()[group.label] ?? !group.folded);
    }, [holdsCurrent, pathname, group.label, group.folded]);

    return (
        <details ref={box} open={holdsCurrent || !group.folded} className="group">
            <summary
                onClick={() => saveChoice(group.label, !box.current?.open)}
                className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-white/45 transition hover:text-white [&::-webkit-details-marker]:hidden"
            >
                {group.label}
                {waiting > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-xs font-bold text-black group-open:hidden">{waiting}</span>}
                <ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-1">
                {group.items.map((item) => (
                    <NavLink key={item.href} item={item} pathname={pathname} count={counts[item.href] ?? 0} onNavigate={onNavigate} />
                ))}
            </div>
        </details>
    );
}

function SidebarNav({
                         role,
                         pathname,
                         unreadCount,
                         onNavigate,
                     }: {
    role: UserRole;
    pathname: string | null;
    unreadCount: number;
    onNavigate?: () => void;
}) {
    const { level, pendingApprovals } = useViewer();
    // Only owners get the read-only oversight page.
    const groups =
        role === "admin" && level === "owner"
            ? navConfig.admin.map((group) =>
                  group.label === "Settings" ? { ...group, items: [...group.items, { label: "Oversight", href: "/admin/oversight", icon: Eye }] } : group
              )
            : navConfig[role];
    // How many things are waiting behind a link.
    const counts: Record<string, number> = { [`/${role}/messages`]: unreadCount, "/admin/approvals": pendingApprovals };
    const panelName = role === "admin" && level ? level : role;

    return (
        <>
            <Link href="/" onClick={onNavigate} className="mb-8 flex items-center gap-3 px-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl accent-violet">
                    <Sparkles size={17} />
                </div>
                <div>
                    <h2 className="text-lg font-bold tracking-tight">
                        {BUSINESS.shortName}<span className="text-amber-300">.</span>
                    </h2>
                    <p className="text-xs uppercase tracking-[0.2em] text-white/40">{panelName} panel</p>
                </div>
            </Link>

            <nav className="space-y-1">
                {groups.map((group) =>
                    group.label ? (
                        <NavSection key={group.label} group={{ ...group, label: group.label }} pathname={pathname} counts={counts} onNavigate={onNavigate} />
                    ) : (
                        group.items.map((item) => (
                            <NavLink key={item.href} item={item} pathname={pathname} count={counts[item.href] ?? 0} onNavigate={onNavigate} />
                        ))
                    )
                )}
            </nav>
        </>
    );
}

export default function Sidebar({
                                     role,
                                     open,
                                     onClose,
                                     unreadCount = 0,
                                 }: {
    role: UserRole;
    open: boolean;
    onClose: () => void;
    unreadCount?: number;
}) {
    const pathname = usePathname();

    return (
        <>
            {/* Desktop sidebar: always visible, part of the grid layout */}
            <aside className="hidden border-r border-white/10 bg-[#0d0d0f] lg:block">
                <div className="sticky top-0 flex h-screen flex-col overflow-y-auto px-4 py-6">
                    <SidebarNav role={role} pathname={pathname} unreadCount={unreadCount} />
                </div>
            </aside>

            {/* Mobile drawer: hidden off-canvas, toggled from the Topbar hamburger */}
            <div className={`fixed inset-0 z-40 lg:hidden ${open ? "" : "pointer-events-none"}`}>
                <div
                    onClick={onClose}
                    aria-hidden="true"
                    className={`absolute inset-0 bg-black/60 transition-opacity duration-300 ${
                        open ? "opacity-100" : "opacity-0"
                    }`}
                />

                <div
                    className={`absolute inset-y-0 left-0 flex w-72 max-w-[80vw] flex-col overflow-y-auto border-r border-white/10 bg-[#0d0d0f] px-4 py-6 transition-transform duration-300 ${
                        open ? "translate-x-0" : "-translate-x-full"
                    }`}
                >
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close menu"
                        className="mb-4 ml-auto flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/70 transition hover:bg-white/10"
                    >
                        <X size={16} />
                    </button>

                    <SidebarNav role={role} pathname={pathname} unreadCount={unreadCount} onNavigate={onClose} />
                </div>
            </div>
        </>
    );
}
