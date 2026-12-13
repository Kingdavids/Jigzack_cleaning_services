'use client';

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { getBriefing, type BriefingResult } from "@/app/admin/actions/ai";
import { naira } from "@/lib/customer/billing";

// "What's going on today?" on the admin dashboard. The same briefing is emailed
// to the admins each morning.
export default function BriefingCard() {
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<BriefingResult | null>(null);

    const run = async () => {
        setBusy(true);
        const answer = await getBriefing().catch((): BriefingResult => ({ success: false, error: "No connection. Please try again." }));
        setResult(answer);
        setBusy(false);
    };

    return (
        <section aria-label="Briefing" className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-base font-bold tracking-tight">
                    <Sparkles className="h-4 w-4 text-amber-300" />
                    Today&apos;s briefing
                </h2>
                <button
                    type="button"
                    onClick={run}
                    disabled={busy}
                    className="rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-black transition hover:bg-amber-300 disabled:opacity-60"
                >
                    {busy ? "Looking..." : result ? "Refresh" : "What's going on today?"}
                </button>
            </div>

            <div aria-live="polite">
                {result && !result.success && <p className="mt-3 text-sm text-red-300">{result.error}</p>}

                {result?.success && (
                    <div className="mt-3 space-y-3 text-sm">
                        {result.summary && <p className="whitespace-pre-line leading-relaxed text-white/90">{result.summary}</p>}
                        {result.note && <p className="text-xs text-orange-300">{result.note}</p>}
                        <ul className="space-y-1 text-xs text-white/60">
                            {result.lines.map((line) => (
                                <li key={line}>{line}</li>
                            ))}
                        </ul>
                        {result.behind.length > 0 && (
                            <div className="text-xs text-white/60">
                                <p className="font-semibold text-white/80">Furthest behind</p>
                                <ul className="mt-1 space-y-1">
                                    {result.behind.map((account, index) => (
                                        <li key={index}>
                                            {account.name}: {naira(account.owed)} over {account.invoices} invoices
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}
