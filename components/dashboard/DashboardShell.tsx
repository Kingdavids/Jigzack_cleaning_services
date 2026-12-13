'use client';

import { ReactNode, useState } from "react";
import { UserRole } from "@/lib/dashboard-types";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import OpenFromHash from "./OpenFromHash";

interface DashboardShellProps {
    role: UserRole;
    profileId: string;
    title: string;
    subtitle: string;
    unreadCount?: number;
    children: ReactNode;
}

export default function DashboardShell({
                                           role,
                                           profileId,
                                           title,
                                           subtitle,
                                           unreadCount,
                                           children,
                                       }: DashboardShellProps) {
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    return (
        <div className="min-h-screen bg-[#0a0a0b] text-white">
            <OpenFromHash />
            <div className="grid min-h-screen lg:grid-cols-[260px_1fr]">
                <Sidebar role={role} open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} unreadCount={unreadCount} />

                <div className="flex min-h-screen min-w-0 flex-col">
                    <Topbar
                        title={title}
                        subtitle={subtitle}
                        unreadCount={unreadCount}
                        role={role}
                        profileId={profileId}
                        onOpenMenu={() => setMobileNavOpen(true)}
                    />

                    <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">
                        <div className="mx-auto max-w-7xl space-y-5">{children}</div>
                    </main>
                </div>
            </div>
        </div>
    );
}
