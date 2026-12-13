'use client';

import { useEffect, useState, type ReactNode } from "react";

export type PageTab = {
    id: string;
    label: string;
    // How many things are in the tab. Amber when some of them need someone to act.
    badge?: number;
    alert?: boolean;
    content: ReactNode;
};

// Splits a long page into tabs. Every panel stays on the page and is only
// hidden, so half-filled forms, ticked invoices and searches survive a switch.
// A link to a tab (#paid), or to something inside one, opens that tab.
export default function PageTabs({ tabs, label }: { tabs: PageTab[]; label: string }) {
    const [chosen, setChosen] = useState(tabs[0]?.id);
    // A tab that has gone (a tenant has no billing tab, say) falls back to the first.
    const active = tabs.some((tab) => tab.id === chosen) ? chosen : tabs[0]?.id;

    useEffect(() => {
        const follow = () => {
            const id = window.location.hash.slice(1);
            if (!id) return;

            const panel = document.getElementById(id)?.closest<HTMLElement>("[data-tab-panel]");
            setChosen(panel?.dataset.tabPanel ?? id);
        };

        follow();
        window.addEventListener("hashchange", follow);
        return () => window.removeEventListener("hashchange", follow);
    }, []);

    const choose = (id: string) => {
        setChosen(id);
        // Keeps the tab after a refresh, without adding a step to the Back button.
        window.history.replaceState(window.history.state, "", `#${id}`);
    };

    return (
        <div>
            <div role="tablist" aria-label={label} className="mb-6 flex flex-wrap gap-x-1 border-b border-white/10">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active === tab.id}
                        onClick={() => choose(tab.id)}
                        className={`flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-4 text-sm font-semibold transition ${
                            active === tab.id ? "border-amber-400 text-amber-300" : "border-transparent text-white/60 hover:text-white"
                        }`}
                    >
                        {tab.label}
                        {tab.badge ? (
                            <span className={`rounded-full px-1.5 text-xs font-bold ${tab.alert ? "bg-amber-400 text-black" : "bg-white/10 text-white/70"}`}>
                                {tab.badge}
                            </span>
                        ) : null}
                    </button>
                ))}
            </div>

            {tabs.map((tab) => (
                <div key={tab.id} role="tabpanel" data-tab-panel={tab.id} hidden={active !== tab.id} className="space-y-6">
                    {tab.content}
                </div>
            ))}
        </div>
    );
}
