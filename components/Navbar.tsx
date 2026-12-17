'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import ThemeToggle from '@/components/ThemeToggle';
import { BUSINESS } from "@/lib/config/business";
import { FestiveLights, LogoHat } from "@/components/christmas/Christmas";

const NAV_LINKS = [
    { href: '/', label: 'Home' },
    { href: '/services', label: 'Our Services' },
    { href: '/about', label: 'About Us' },
    { href: '/news', label: 'News' },
    { href: '/contact', label: 'Contact Us' },
];

export default function Navbar() {
    const [open, setOpen] = useState(false);

    return (
        <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/10 bg-slate-950/70 backdrop-blur-xl">
            <FestiveLights />
            <div className="mx-auto max-w-7xl px-6 py-4 md:px-10">
                <div className="flex items-center justify-between gap-6">
                    <Link
                        href="/"
                        onClick={() => setOpen(false)}
                        className="flex shrink-0 items-center gap-2 text-xl font-extrabold tracking-tight text-amber-500"
                    >
                        <LogoHat>
                            <Image src="/images/logo-mark.png" alt="" width={32} height={32} className="h-8 w-8" priority />
                        </LogoHat>
                        <span>
                            {BUSINESS.shortName}<span className="text-amber-300">.</span>
                        </span>
                    </Link>

                    <nav className="hidden flex-1 items-center justify-center gap-7 whitespace-nowrap lg:flex xl:gap-10">
                        {NAV_LINKS.map((link) => (
                            <Link
                                key={link.href}
                                href={link.href}
                                className="text-white/85 transition hover:text-amber-300"
                            >
                                {link.label}
                            </Link>
                        ))}
                    </nav>

                    <div className="flex shrink-0 items-center gap-3 max-md:gap-0.5 max-md:rounded-full max-md:border max-md:border-white/10 max-md:bg-white/[0.04] max-md:p-1">
                        <ThemeToggle className="max-md:rounded-full max-md:border-0 max-md:bg-transparent" />
                        <Link
                            href="/auth"
                            className="hidden rounded-xl bg-amber-400 px-5 py-2 font-semibold text-black shadow-lg transition hover:bg-amber-300 md:inline-block"
                        >
                            Get started
                        </Link>

                        <button
                            type="button"
                            onClick={() => setOpen((v) => !v)}
                            aria-label={open ? "Close menu" : "Open menu"}
                            aria-expanded={open}
                            className="flex h-10 w-10 shrink-0 flex-col items-center justify-center gap-1.5 rounded-full bg-amber-400 text-black transition hover:bg-amber-300 lg:hidden"
                        >
                            {/* Two lines, the lower one shorter, that cross into an X. */}
                            <span aria-hidden className={`h-0.5 w-5 rounded-full bg-current transition-transform duration-300 ${open ? "translate-y-1 rotate-45" : ""}`} />
                            <span aria-hidden className={`h-0.5 rounded-full bg-current transition-all duration-300 ${open ? "w-5 -translate-y-1 -rotate-45" : "w-3 translate-x-1"}`} />
                        </button>
                    </div>
                </div>
            </div>

            <div
                className={[
                    "overflow-hidden border-t border-white/10 transition-[max-height] duration-300 ease-out lg:hidden",
                    open ? "max-h-96" : "max-h-0 border-t-0",
                ].join(" ")}
            >
                <nav className="flex flex-col gap-1 px-6 py-4">
                    {NAV_LINKS.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            onClick={() => setOpen(false)}
                            className="rounded-lg px-3 py-2.5 font-medium text-white/85 transition hover:bg-white/5 hover:text-amber-300"
                        >
                            {link.label}
                        </Link>
                    ))}

                    <div className="mt-3 border-t border-white/10 pt-4">
                        <Link
                            href="/auth"
                            onClick={() => setOpen(false)}
                            className="block rounded-xl bg-amber-400 px-5 py-2.5 text-center font-semibold text-black shadow-lg transition hover:bg-amber-300"
                        >
                            Get started
                        </Link>
                    </div>
                </nav>
            </div>
        </header>
    );
}
