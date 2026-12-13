'use client';

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { ADMIN_SEARCH_INDEX, type SearchEntry } from "@/lib/dashboard/searchIndex";
import { searchRecords, type SearchHit } from "@/app/admin/search-actions";

function matches(entry: SearchEntry, query: string) {
    const haystack = `${entry.label} ${entry.description} ${entry.keywords.join(" ")}`.toLowerCase();
    return query
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .every((word) => haystack.includes(word));
}

// Finds a page or feature by name instead of hunting through the sidebar.
// Opens with the search button in the topbar, or Ctrl/Cmd+K from anywhere.
export default function DashboardSearch() {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [highlighted, setHighlighted] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);

    const [hits, setHits] = useState<SearchHit[]>([]);
    const [searching, setSearching] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const latest = useRef(0);

    const pages = useMemo(() => {
        const list = query.trim() ? ADMIN_SEARCH_INDEX.filter((entry) => matches(entry, query)) : ADMIN_SEARCH_INDEX;
        return list.slice(0, query.trim() ? 4 : 8);
    }, [query]);

    // Customers and invoices, looked up a moment after typing stops. A slow
    // answer to an older search is ignored.
    useEffect(() => {
        const term = query.trim();
        const ticket = ++latest.current;

        if (term.length < 2) {
            setHits([]);
            setProblem(null);
            setSearching(false);
            return;
        }

        setSearching(true);
        const timer = setTimeout(async () => {
            try {
                const found = await searchRecords(term);
                if (latest.current === ticket) {
                    setHits(found.hits);
                    setProblem(found.error ?? null);
                }
            } catch {
                if (latest.current === ticket) {
                    setHits([]);
                    setProblem("The search ran into a problem. Please try again.");
                }
            } finally {
                if (latest.current === ticket) setSearching(false);
            }
        }, 250);

        return () => clearTimeout(timer);
    }, [query]);

    // One list to move through with the arrow keys: records first, then pages.
    const results: { key: string; title: string; detail: string; href: string; group: string }[] = [
        ...hits.map((h) => ({ key: `${h.kind}:${h.href}`, title: h.title, detail: h.detail, href: h.href, group: h.kind === "customer" ? "Customers" : "Invoices" })),
        ...pages.map((p) => ({ key: `page:${p.label}`, title: p.label, detail: p.description, href: p.href, group: "Pages and features" })),
    ];

    const changeQuery = (value: string) => {
        setQuery(value);
        setHighlighted(0);
    };

    const close = () => {
        setOpen(false);
        setQuery("");
        setHits([]);
        setHighlighted(0);
    };

    const go = (entry: { href: string }) => {
        router.push(entry.href);
        close();
    };

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setOpen(true);
            } else if (event.key === "Escape" && open) {
                close();
            }
        };

        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open]);

    useEffect(() => {
        if (open) inputRef.current?.focus();
    }, [open]);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="hidden items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white/60 transition hover:bg-white/10 hover:text-white xl:flex"
            >
                <Search size={16} />
                <span>Search</span>
                <kbd className="ml-2 rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-white/40">Ctrl K</kbd>
            </button>

            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Search the dashboard"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/80 transition hover:bg-white/10 xl:hidden max-sm:h-10 max-sm:w-10 max-sm:rounded-full max-sm:border-0 max-sm:bg-transparent"
            >
                <Search size={18} />
            </button>

            {open &&
                typeof document !== "undefined" &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[10vh]" role="presentation">
                        <div className="absolute inset-0 bg-black/70" onClick={close} aria-hidden="true" />

                        <div
                            role="dialog"
                            aria-modal="true"
                            className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-[#141518] shadow-2xl"
                        >
                            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
                                <Search size={18} className="shrink-0 text-white/40" />
                                <input
                                    ref={inputRef}
                                    value={query}
                                    onChange={(e) => changeQuery(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "ArrowDown") {
                                            e.preventDefault();
                                            setHighlighted((h) => Math.min(h + 1, results.length - 1));
                                        } else if (e.key === "ArrowUp") {
                                            e.preventDefault();
                                            setHighlighted((h) => Math.max(h - 1, 0));
                                        } else if (e.key === "Enter" && results[highlighted]) {
                                            go(results[highlighted]);
                                        }
                                    }}
                                    placeholder="Search a name, invoice number, phone, email, address, or a page..."
                                    className="h-8 w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30"
                                />
                                <kbd className="shrink-0 rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-white/40">
                                    Esc
                                </kbd>
                            </div>

                            <div className="max-h-[50vh] overflow-y-auto p-2">
                                {problem && results.length > 0 && <p className="px-3 pt-2 text-xs text-amber-300">{problem}</p>}
                                {results.length === 0 ? (
                                    <p className="px-3 py-6 text-center text-sm text-white/40">
                                        {searching ? "Searching..." : problem ?? `Nothing matches "${query}".`}
                                    </p>
                                ) : (
                                    results.map((entry, index) => (
                                        <div key={entry.key}>
                                            {(index === 0 || results[index - 1].group !== entry.group) && (
                                                <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-white/35">
                                                    {entry.group}
                                                    {searching && index === 0 && entry.group === "Pages and features" ? " · searching customers and invoices..." : ""}
                                                </p>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => go(entry)}
                                                onMouseEnter={() => setHighlighted(index)}
                                                className={`block w-full rounded-xl px-3 py-2.5 text-left transition ${
                                                    index === highlighted ? "bg-amber-400/15" : "hover:bg-white/[0.05]"
                                                }`}
                                            >
                                                <p className={`text-sm font-semibold ${index === highlighted ? "text-amber-300" : "text-white"}`}>{entry.title}</p>
                                                <p className="mt-0.5 text-xs text-white/50">{entry.detail}</p>
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </>
    );
}
