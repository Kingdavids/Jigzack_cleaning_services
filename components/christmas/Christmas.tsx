'use client';

import { useSyncExternalStore, type ReactNode } from "react";
import { isChristmasSeason } from "@/lib/season";

// A line of the page's address in development: ?xmas=1 shows the festive
// touches on any day and ?xmas=0 hides them, for checking how they look.
function forced() {
    if (process.env.NODE_ENV === "production") return null;

    const value = new URLSearchParams(window.location.search).get("xmas");

    return value === "1" ? true : value === "0" ? false : null;
}

const subscribe = () => () => undefined;

// False on the server and on the first paint, so the page never mismatches.
export function useChristmas() {
    return useSyncExternalStore(
        subscribe,
        () => forced() ?? isChristmasSeason(),
        () => false
    );
}

// A Father Christmas hat tipped onto the top corner of a logo. Wrap the logo
// in it; outside the season it is just the logo.
export function LogoHat({ children, className = "" }: { children: ReactNode; className?: string }) {
    const on = useChristmas();

    return (
        <span className={`relative inline-block shrink-0 ${className}`}>
            {children}
            {on && (
                <svg
                    aria-hidden="true"
                    viewBox="0 0 64 56"
                    className="pointer-events-none absolute drop-shadow-sm"
                    style={{ left: "21%", top: "-12%", width: "58%", transform: "rotate(-9deg)", transformOrigin: "50% 85%" }}
                >
                    <path d="M8 42C10 20 24 6 44 6c4 0 8 1 11 3-9 1-14 7-15 14-1 6 1 12 4 19z" fill="#d92d2d" />
                    <path d="M30 8c6-3 14-3 20 2-8 0-14 5-16 12z" fill="#ef4a4a" opacity=".55" />
                    <rect x="3" y="38" width="58" height="14" rx="7" fill="#fff" />
                    <circle cx="55" cy="10" r="7" fill="#fff" />
                </svg>
            )}
        </span>
    );
}

const FLAKES = Array.from({ length: 26 }, (_, i) => ({
    left: `${(i * 37 + 11) % 100}%`,
    size: 3 + ((i * 5) % 5),
    duration: 9 + ((i * 7) % 9),
    delay: -((i * 13) % 17),
    drift: ((i * 11) % 7) * 8 - 24,
}));

// Gentle snow behind everything, never in the way of a tap.
export function Snowfall() {
    const on = useChristmas();

    if (!on) return null;

    return (
        <div aria-hidden="true" className="snowfall pointer-events-none fixed inset-0 z-[5] overflow-hidden">
            {FLAKES.map((f, i) => (
                <span
                    key={i}
                    className="snowflake"
                    style={{
                        left: f.left,
                        width: f.size,
                        height: f.size,
                        animationDuration: `${f.duration}s`,
                        animationDelay: `${f.delay}s`,
                        ["--drift" as string]: `${f.drift}px`,
                    }}
                />
            ))}
        </div>
    );
}

// A string of coloured lights along the bottom edge of a header.
export function FestiveLights() {
    const on = useChristmas();

    if (!on) return null;

    return (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-2 flex justify-around overflow-hidden px-2">
            {Array.from({ length: 28 }, (_, i) => (
                <span key={i} className={`xmas-bulb xmas-bulb-${i % 4}`} style={{ animationDelay: `${(i % 7) * 0.35}s` }} />
            ))}
        </div>
    );
}

// "Merry Christmas" for the places that have room for a line of words.
export function ChristmasChip({ className = "" }: { className?: string }) {
    const on = useChristmas();

    if (!on) return null;

    return (
        <span className={`flex w-fit items-center gap-2 rounded-full border border-red-400/30 bg-red-500/10 px-4 py-1.5 text-xs font-semibold text-red-300 ${className}`}>
            <span aria-hidden="true">🎄</span>
            Compliments of the season from all of us at Jigzack
        </span>
    );
}
