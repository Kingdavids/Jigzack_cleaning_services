'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, CreditCard, LayoutDashboard, Menu, MessageSquare, Users } from "lucide-react";
import { useViewer } from "@/components/dashboard/ViewerContext";

const TABS = {
    // The customer's whole menu, so they have no "More".
    customer: [
        { href: "/customer", label: "Home", icon: LayoutDashboard },
        { href: "/customer/payments", label: "Payments", icon: CreditCard },
        { href: "/customer/schedule", label: "Schedule", icon: CalendarDays },
        { href: "/customer/messages", label: "Messages", icon: MessageSquare },
    ],
    admin: [
        { href: "/admin", label: "Home", icon: LayoutDashboard },
        { href: "/admin/customers", label: "People", icon: Users },
        { href: "/admin/payments", label: "Money", icon: CreditCard },
        { href: "/admin/messages", label: "Inbox", icon: MessageSquare },
    ],
};

const tab = "relative flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold";

function Count({ value }: { value: number }) {
    if (value <= 0) return null;

    return <span className="absolute left-1/2 top-1 ml-1.5 rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-black">{value}</span>;
}

// The main pages within thumb reach on a phone or small tablet. "onMore" opens
// the full menu for the pages that don't fit.
export default function PhoneTabBar({ role, unreadCount = 0, onMore }: { role: "admin" | "customer"; unreadCount?: number; onMore?: () => void }) {
    const pathname = usePathname();
    const { pendingApprovals } = useViewer();

    return (
        <nav
            aria-label="Main pages"
            className={`fixed inset-x-0 bottom-0 z-30 grid border-t border-white/10 bg-[#0d0d0f] pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden ${onMore ? "grid-cols-5" : "grid-cols-4"}`}
        >
            {TABS[role].map(({ href, label, icon: Icon }) => {
                // A page inside a section (one customer's profile) keeps its tab lit.
                const current = pathname === href || (href !== `/${role}` && Boolean(pathname?.startsWith(`${href}/`)));

                return (
                    <Link key={href} href={href} aria-current={current ? "page" : undefined} className={`${tab} ${current ? "text-amber-300" : "text-white/55"}`}>
                        <Icon size={20} />
                        {label}
                        {href.endsWith("/messages") && <Count value={unreadCount} />}
                    </Link>
                );
            })}
            {onMore && (
                <button type="button" onClick={onMore} className={`${tab} text-white/55`}>
                    <Menu size={20} />
                    More
                    {/* Approvals live behind this button. */}
                    <Count value={pendingApprovals} />
                </button>
            )}
        </nav>
    );
}
