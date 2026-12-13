'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { FilePlus, HandCoins, Plus, Receipt, Recycle, UserPlus, Wallet } from "lucide-react";

const ACTIONS = [
    { label: "Record a payment", hint: "Against an unpaid invoice", path: "/admin/payments", anchor: "unpaid", icon: Wallet },
    { label: "Record an advance payment", hint: "Several months paid upfront", path: "/admin/payments", anchor: "record-advance", icon: HandCoins },
    { label: "Create an invoice", hint: "A one-off invoice", path: "/admin/payments", anchor: "new-invoice", icon: FilePlus },
    { label: "Log an expense", hint: "Fuel, repairs, supplies", path: "/admin/expenses", anchor: "log-expense", icon: Receipt },
    { label: "Log recyclables", hint: "Material in or out", path: "/admin/recyclables", anchor: "log-recyclables", icon: Recycle },
    { label: "Add a person", hint: "Billed monthly, not registered", path: "/admin/customers/unregistered", anchor: "add-person", icon: UserPlus },
];

// The things admins start most often, one tap from any admin page.
export default function QuickActions() {
    const pathname = usePathname();
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;

        const outside = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
        const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);

        window.addEventListener("pointerdown", outside);
        window.addEventListener("keydown", escape);
        return () => {
            window.removeEventListener("pointerdown", outside);
            window.removeEventListener("keydown", escape);
        };
    }, [open]);

    const go = (event: MouseEvent, path: string, anchor: string) => {
        setOpen(false);
        if (pathname !== path) return;

        // Already on the page: a route change would not announce the new anchor, so say it here.
        event.preventDefault();
        window.history.replaceState(window.history.state, "", `#${anchor}`);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
    };

    return (
        <div ref={box} className="relative">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                aria-haspopup="menu"
                aria-label="New"
                className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 text-sm font-bold text-black transition hover:bg-amber-300 max-sm:h-10 max-sm:min-w-10 max-sm:rounded-full max-sm:px-0"
            >
                <Plus size={18} />
                <span className="hidden sm:inline">New</span>
            </button>

            {open && (
                <div role="menu" className="absolute right-0 top-12 z-40 w-72 max-w-[80vw] rounded-2xl border border-white/10 bg-[#141518] p-2 shadow-2xl max-sm:fixed max-sm:inset-x-4 max-sm:top-[4.5rem] max-sm:w-auto max-sm:max-w-none">
                    {ACTIONS.map(({ label, hint, path, anchor, icon: Icon }) => (
                        <Link
                            key={label}
                            role="menuitem"
                            href={`${path}#${anchor}`}
                            onClick={(event) => go(event, path, anchor)}
                            className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-white/[0.06]"
                        >
                            <Icon size={17} className="shrink-0 text-amber-300" />
                            <span className="min-w-0">
                                <span className="block text-sm font-semibold text-white">{label}</span>
                                <span className="block text-xs text-white/50">{hint}</span>
                            </span>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}
