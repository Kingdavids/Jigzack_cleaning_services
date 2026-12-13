'use client';

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { ChevronDown, MessageCircle, Phone, Search, UserRound, Wallet } from "lucide-react";
import SuspendedTag from "@/components/dashboard/SuspendedTag";
import { formatDate, naira } from "@/lib/customer/billing";
import {
    SHOW_OPTIONS,
    SHOW_PICKUPS,
    SORT_OPTIONS,
    WAIT_DAYS,
    areaTiles,
    callNumber,
    daysSince,
    groupByArea,
    matchesSearch,
    matchesShow,
    noRecentPickup,
    sortCustomers,
    whatsappNumber,
    type ListCustomer,
    type Show,
    type Sort,
} from "@/lib/admin/customerList";

export type DirectoryCustomer = ListCustomer & {
    estate: boolean;
    discountPercent: string | null;
    propertyType: string | null;
    frequency: string | null;
    // Only known to the owner.
    unconfirmed: boolean;
    emailBadge: ReactNode;
    statusBadge: ReactNode;
    // Set for a record with no login, which has no profile to open.
    orphan: ReactNode;
};

const SHOW_LABELS: Record<Show, string> = {
    all: "All",
    owes: "Owes money",
    waiting: `No pickup recorded in ${WAIT_DAYS} days`,
    active: "Active",
    suspended: "Suspended",
};

const SORT_LABELS: Record<Sort, string> = {
    area: "By area",
    name: "Name A to Z",
    owed: "Owes most first",
    waiting: "Longest without pickup",
};

// The "waiting" filter and order are both about pickup dates.
const shows = SHOW_OPTIONS.filter((value) => SHOW_PICKUPS || value !== "waiting");
const sorts = SORT_OPTIONS.filter((value) => SHOW_PICKUPS || value !== "waiting");

// How many names a list shows before asking for more.
const PAGE = 20;

const tag = "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide";
const action = "inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-semibold text-white/80 transition hover:bg-white/10 hover:text-white";

const oneOf = <T extends string>(options: readonly T[], value: string | null, fallback: T): T => (options.includes(value as T) ? (value as T) : fallback);

const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0].toUpperCase())
        .join("");

function pickupText(customer: ListCustomer, today: string) {
    if (!customer.lastPickup) return "No pickup recorded";

    const days = daysSince(customer.lastPickup, today);
    return days === 0 ? "Picked up today" : `Picked up ${days} day${days === 1 ? "" : "s"} ago`;
}

function Row({ customer, today, canAct, open, onToggle }: { customer: DirectoryCustomer; today: string; canAct: boolean; open: boolean; onToggle: () => void }) {
    const call = callNumber(customer.phone);
    const chat = whatsappNumber(customer.whatsapp) ?? whatsappNumber(customer.phone);
    const profile = customer.profileId ? `/admin/customers/${customer.profileId}` : null;

    return (
        <li className="border-b border-white/10 last:border-b-0">
            <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-white/[0.05]">
                <span
                    aria-hidden="true"
                    className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold sm:flex ${
                        customer.suspended ? "bg-red-500/15 text-red-300" : "bg-white/10 text-white/70"
                    }`}
                >
                    {initials(customer.name)}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-bold">{customer.name}</span>
                        {customer.suspended && <SuspendedTag />}
                        {customer.estate && <span className={`${tag} bg-sky-400/10 text-sky-300`}>Estate</span>}
                        {customer.tenant && <span className={`${tag} bg-white/10 text-white/60`}>Tenant</span>}
                        {customer.discountPercent !== null && <span className={`${tag} bg-emerald-400/10 text-emerald-300`}>{customer.discountPercent}% discount</span>}
                        {customer.unconfirmed && <span className={`${tag} bg-amber-400/15 text-amber-300`}>Email not confirmed</span>}
                        {!profile && <span className={`${tag} bg-amber-400/15 text-amber-300`}>No login</span>}
                    </span>
                    <span className="block truncate text-xs text-white/55">{[customer.address, customer.lga].filter(Boolean).join(", ") || "No address"}</span>
                </span>
                <span className="shrink-0 text-right">
                    <span className={`block text-sm font-bold ${customer.owed > 0 ? "text-amber-300" : "text-white/40"}`}>
                        {customer.owed > 0 ? naira(customer.owed) : "Nothing owed"}
                    </span>
                    {SHOW_PICKUPS && (
                        <span className={`block text-xs ${noRecentPickup(customer, today) ? "text-red-300" : "text-white/45"}`}>{pickupText(customer, today)}</span>
                    )}
                </span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-white/40 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>

            {open && (
                <div className="space-y-3 bg-black/20 px-3 py-3 sm:pl-15">
                    <p className="text-sm text-white/70">{[customer.phone, customer.email].filter(Boolean).join(" · ") || "No phone or email"}</p>
                    <p className="text-xs text-white/55">
                        <span className="capitalize">{customer.propertyType ?? "property"}</span>
                        {customer.frequency ? ` · ${customer.frequency}` : ""}
                        {customer.accountCode ? ` · ${customer.accountCode}` : ""}
                        {SHOW_PICKUPS && customer.lastPickup ? ` · last pickup ${formatDate(customer.lastPickup)}` : ""}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        {customer.statusBadge}
                        {customer.emailBadge}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {call && (
                            <a href={`tel:${call}`} className={action}>
                                <Phone size={16} />
                                Call
                            </a>
                        )}
                        {chat && (
                            <a href={`https://wa.me/${chat}`} target="_blank" rel="noreferrer" className={action}>
                                <MessageCircle size={16} />
                                WhatsApp
                            </a>
                        )}
                        {profile && !customer.tenant && (
                            <Link href={`${profile}#invoices`} className={action}>
                                <Wallet size={16} />
                                {canAct && customer.owed > 0 ? "Record payment" : "Invoices"}
                            </Link>
                        )}
                        {profile && (
                            <Link href={profile} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-bold text-black transition hover:bg-amber-300">
                                <UserRound size={16} />
                                Open profile
                            </Link>
                        )}
                    </div>
                    {customer.orphan}
                </div>
            )}
        </li>
    );
}

// Every customer on one line each. To save scrolling, areas are shown first and
// tapping one lists its customers; a search or another order lists names directly.
// Searching, filtering and ordering happen here as you go, and the choices are
// kept in the address so Back returns to them.
export default function CustomerDirectory({
    customers,
    today,
    canAct,
    onlyUnconfirmed,
    unconfirmedCount,
    tiles,
}: {
    customers: DirectoryCustomer[];
    // yyyy-mm-dd, from the server so both renders agree.
    today: string;
    canAct: boolean;
    onlyUnconfirmed: boolean;
    // Null when this admin can't see email statuses.
    unconfirmedCount: number | null;
    // Off when the page has already narrowed the list, so no one hides in a tile.
    tiles: boolean;
}) {
    const params = useSearchParams();
    const [search, setSearch] = useState(params.get("q") ?? "");
    const [show, setShow] = useState<Show>(oneOf(shows, params.get("status"), "all"));
    const [sort, setSort] = useState<Sort>(oneOf(sorts, params.get("sort"), "area"));
    const [open, setOpen] = useState<string | null>(null);
    // The tapped area. Null until one is tapped, which shows the busiest; "" after closing it.
    const [area, setArea] = useState<string | null>(params.get("area"));
    const [limit, setLimit] = useState(PAGE);
    const panel = useRef<HTMLElement>(null);

    const address = (changes: Record<string, string>) => {
        const next = new URLSearchParams(params.toString());

        for (const [key, value] of Object.entries({ q: search.trim(), status: show === "all" ? "" : show, sort: sort === "area" ? "" : sort, ...changes })) {
            if (value) next.set(key, value);
            else next.delete(key);
        }

        const query = next.toString();
        return `/admin/customers${query ? `?${query}` : ""}`;
    };
    // Every change of list starts again from its first names.
    const remember = (changes: Record<string, string>) => {
        setLimit(PAGE);
        window.history.replaceState(window.history.state, "", address(changes));
    };

    const found = sortCustomers(
        customers.filter((c) => matchesSearch(c, search) && matchesShow(c, show, today)),
        sort
    );
    const owed = found.reduce((sum, c) => sum + c.owed, 0);

    const rows = (list: DirectoryCustomer[]) =>
        list.map((customer) => (
            <Row
                key={customer.id}
                customer={customer}
                today={today}
                canAct={canAct}
                open={open === customer.id}
                onToggle={() => setOpen(open === customer.id ? null : customer.id)}
            />
        ));

    const areas = tiles && sort === "area" && !search.trim() ? areaTiles(found) : [];
    // One area alone needs no tiles.
    const tiled = areas.length > 1;
    const current = tiled && area !== "" ? (areas.find((group) => group.area === area) ?? areas[0]) : null;

    const pickArea = (name: string) => {
        setArea(name);
        remember({ area: name });
        // On a phone the list sits below the tiles, so bring it into view.
        if (name) setTimeout(() => panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    };

    // The names of one list, a page at a time.
    const paged = (list: DirectoryCustomer[]) => (
        <>
            <ul>{rows(list.slice(0, limit))}</ul>
            {list.length > limit && (
                <button
                    type="button"
                    onClick={() => setLimit(limit + PAGE)}
                    className="w-full border-t border-white/10 py-3 text-sm font-semibold text-amber-300 transition hover:bg-white/[0.05]"
                >
                    Show {Math.min(PAGE, list.length - limit)} more{list.length - limit > PAGE ? ` of ${list.length - limit}` : ""}
                </button>
            )}
        </>
    );

    const chip = (active: boolean) =>
        `inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm transition ${
            active ? "border-amber-400 bg-amber-400 font-semibold text-black" : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
        }`;

    return (
        <div className="space-y-4">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                <input
                    type="search"
                    value={search}
                    onChange={(event) => {
                        setSearch(event.target.value);
                        remember({ q: event.target.value.trim() });
                    }}
                    aria-label="Search customers"
                    placeholder="Search by name, phone, email, address or account code"
                    className="h-11 w-full rounded-xl border border-white/10 bg-white/8 pl-9 pr-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-amber-300/50"
                />
            </div>

            <div className="flex flex-wrap items-center gap-2">
                {shows.map((value) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={show === value}
                        onClick={() => {
                            setShow(value);
                            remember({ status: value === "all" ? "" : value });
                        }}
                        className={chip(show === value)}
                    >
                        {SHOW_LABELS[value]}
                        <span className={show === value ? "opacity-70" : "text-white/40"}>{customers.filter((c) => matchesShow(c, value, today)).length}</span>
                    </button>
                ))}
                {unconfirmedCount !== null && (
                    <Link href={address({ email: onlyUnconfirmed ? "" : "unconfirmed" })} aria-current={onlyUnconfirmed ? "page" : undefined} className={chip(onlyUnconfirmed)}>
                        Email not confirmed
                        <span className={onlyUnconfirmed ? "opacity-70" : "text-white/40"}>{unconfirmedCount}</span>
                    </Link>
                )}
                <select
                    value={sort}
                    onChange={(event) => {
                        const value = oneOf(sorts, event.target.value, "area");
                        setSort(value);
                        remember({ sort: value === "area" ? "" : value });
                    }}
                    aria-label="Order of the list"
                    className="h-10 rounded-xl border border-white/10 bg-[#141518] px-3 text-sm text-white outline-none sm:ml-auto"
                >
                    {sorts.map((value) => (
                        <option key={value} value={value}>
                            {SORT_LABELS[value]}
                        </option>
                    ))}
                </select>
            </div>

            <p className="text-xs text-white/55" aria-live="polite">
                {found.length} customer{found.length === 1 ? "" : "s"} · {naira(owed)} owed
            </p>

            {found.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/60">
                    {search.trim() ? `No customers match "${search.trim()}".` : customers.length === 0 ? "No customers yet." : "Nobody in this list."}
                </p>
            ) : tiled ? (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                        {areas.map((group) => {
                            const picked = current?.area === group.area;

                            return (
                                <button
                                    key={group.area}
                                    type="button"
                                    aria-pressed={picked}
                                    onClick={() => pickArea(picked ? "" : group.area)}
                                    className={`flex flex-col rounded-2xl border p-4 text-left transition hover:bg-white/[0.07] ${
                                        picked ? "border-amber-400 bg-white/[0.07]" : "border-white/10 bg-white/[0.03]"
                                    }`}
                                >
                                    <span className="text-sm font-bold capitalize">{group.area}</span>
                                    <span className="text-xs text-white/55">
                                        {group.customers.length} customer{group.customers.length === 1 ? "" : "s"}
                                    </span>
                                    <span className={`mt-2 text-lg font-bold ${group.owed > 0 ? "text-amber-300" : "text-white/40"}`}>{naira(group.owed)}</span>
                                    <span aria-hidden="true" className="mt-2 block h-1 w-full overflow-hidden rounded-full bg-white/10">
                                        <span className="block h-full bg-amber-400" style={{ width: `${Math.round((group.owing / group.customers.length) * 100)}%` }} />
                                    </span>
                                    <span className="mt-1 text-xs text-white/55">
                                        {group.owing} of {group.customers.length} owe
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {current ? (
                        <section ref={panel} aria-label={current.area} className="scroll-mt-28 overflow-hidden rounded-2xl border border-white/10">
                            <h3 className="flex justify-between gap-3 bg-white/[0.06] px-3 py-2 text-sm font-bold">
                                <span className="capitalize">
                                    {current.area} · {current.customers.length}
                                </span>
                                <span className={current.owed > 0 ? "text-amber-300" : "text-white/40"}>{naira(current.owed)} owed</span>
                            </h3>
                            {paged(current.customers)}
                        </section>
                    ) : (
                        <p className="text-sm text-white/55">Tap an area to see its customers.</p>
                    )}
                </div>
            ) : sort === "area" && !search.trim() ? (
                <div className="space-y-4">
                    {groupByArea(found).map((group) => (
                        <section key={group.area} aria-label={group.area} className="overflow-hidden rounded-2xl border border-white/10">
                            <h3 className="flex justify-between gap-3 bg-white/[0.06] px-3 py-2 text-sm font-bold">
                                <span className="capitalize">
                                    {group.area} · {group.customers.length}
                                </span>
                                <span className={group.owed > 0 ? "text-amber-300" : "text-white/40"}>{naira(group.owed)} owed</span>
                            </h3>
                            <ul>{rows(group.customers)}</ul>
                        </section>
                    ))}
                </div>
            ) : (
                <div className="overflow-hidden rounded-2xl border border-white/10">{paged(found)}</div>
            )}
        </div>
    );
}
