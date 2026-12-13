'use client';

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { LogOut, Moon, Sun, UserRound } from "lucide-react";

const row = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/85 transition hover:bg-white/[0.06]";

// One button on a phone for the person themselves: who they are, light or dark,
// and log out. Wider screens have room to show those in the top bar.
export default function AccountMenu({ name, detail, onLogout }: { name?: string | null; detail?: string | null; onLogout: () => void }) {
    const { resolvedTheme, setTheme } = useTheme();
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    // Only read once the menu is open, which is always in the browser.
    const isDark = resolvedTheme !== "light";

    const initials = (name ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join("");

    useEffect(() => {
        if (!open) return;

        const outside = (event: PointerEvent) => {
            if (!box.current?.contains(event.target as Node)) setOpen(false);
        };
        const escape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setOpen(false);
        };

        window.addEventListener("pointerdown", outside);
        window.addEventListener("keydown", escape);
        return () => {
            window.removeEventListener("pointerdown", outside);
            window.removeEventListener("keydown", escape);
        };
    }, [open]);

    return (
        <div ref={box} className="relative sm:hidden">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-label="Your account"
                aria-haspopup="menu"
                aria-expanded={open}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-400/15 text-xs font-bold text-amber-300"
            >
                {initials || <UserRound size={20} strokeWidth={1.8} />}
            </button>

            {open && (
                <div role="menu" className="absolute right-0 top-12 z-40 w-56 rounded-2xl border border-white/10 bg-[#141518] p-2 shadow-2xl">
                    {name && (
                        <div className="border-b border-white/10 px-3 pb-2 pt-1">
                            <p className="truncate text-sm font-bold text-white">{name}</p>
                            {detail && <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">{detail}</p>}
                        </div>
                    )}
                    <button type="button" role="menuitem" onClick={() => setTheme(isDark ? "light" : "dark")} className={`mt-1 ${row}`}>
                        {isDark ? <Sun size={18} /> : <Moon size={18} />}
                        {isDark ? "Light mode" : "Dark mode"}
                    </button>
                    <button type="button" role="menuitem" onClick={onLogout} className={row}>
                        <LogOut size={18} />
                        Log out
                    </button>
                </div>
            )}
        </div>
    );
}
