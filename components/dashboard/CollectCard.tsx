import Link from "next/link";
import { ChevronRight, Truck } from "lucide-react";
import { naira } from "@/lib/customer/billing";

// The top of the admin dashboard on a phone: what is owed and the thing to do
// about it, with today's pickups under it. Bigger screens have the money cards
// and the operations strip for this.
export function CollectCard({ amount, accounts, lines, canAct }: { amount: number; accounts: number; lines: { label: string; value: string }[]; canAct: boolean }) {
    return (
        <section aria-label="Still to collect" className="rounded-2xl border border-amber-400/40 bg-white/[0.03] p-5 md:hidden">
            <p className="text-sm text-white/55">Still to collect</p>
            {amount > 0 ? (
                <>
                    <p className="mt-1 text-4xl font-bold text-amber-300">{naira(amount)}</p>
                    <p className="mt-1 text-sm text-white/55">
                        From {accounts} customer{accounts === 1 ? "" : "s"}
                    </p>
                    <dl className="mt-3 space-y-1 border-t border-white/10 pt-3 text-sm">
                        {lines.map((line) => (
                            <div key={line.label} className="flex justify-between gap-3">
                                <dt className="text-white/55">{line.label}</dt>
                                <dd className="font-semibold">{line.value}</dd>
                            </div>
                        ))}
                    </dl>
                </>
            ) : (
                <p className="mt-1 text-2xl font-bold text-emerald-300">Nothing, every invoice is paid</p>
            )}
            <Link
                href="/admin/payments#unpaid"
                className="mt-4 block rounded-xl bg-amber-400 px-4 py-3 text-center font-bold text-black transition hover:bg-amber-300"
            >
                {canAct && amount > 0 ? "Record a payment" : "Open payments"}
            </Link>
        </section>
    );
}

export function TodayPickupsLine({ done, total }: { done: number; total: number }) {
    return (
        <Link href="/admin/tasks" className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm md:hidden">
            <Truck className="h-5 w-5 shrink-0 text-amber-300" />
            <span className="flex-1 font-semibold">Pickups today</span>
            <span className="text-white/55">{total === 0 ? "None scheduled" : `${done} of ${total} done`}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-white/40" />
        </Link>
    );
}
