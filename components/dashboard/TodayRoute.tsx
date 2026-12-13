'use client';

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, MapPin, Navigation, Phone, Truck } from "lucide-react";
import { toast } from "sonner";
import { clearOnTheWay, markOnTheWay, skipStop, startTask } from "@/app/employee/actions";
import type { RouteStop, RouteView } from "@/lib/tasks";

const primary = "min-h-12 rounded-xl bg-amber-400 px-5 text-sm font-bold text-black transition hover:bg-amber-300 disabled:opacity-60";
const secondary = "min-h-12 rounded-xl border border-white/15 px-5 text-sm font-semibold text-white/80 transition hover:bg-white/10 disabled:opacity-60";

function Where({ stop }: { stop: RouteStop }) {
    return (
        <div className="space-y-1 text-sm text-white/70">
            {stop.address && (
                <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                        {stop.address}
                        {stop.landmark ? `, near ${stop.landmark}` : ""}{" "}
                        <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.address)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-amber-300 hover:underline"
                        >
                            Open in Maps
                        </a>
                    </span>
                </p>
            )}
            {stop.phone && (
                <a href={`tel:${stop.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-2 text-white/70 hover:text-white">
                    <Phone className="h-4 w-4" />
                    {stop.phone}
                </a>
            )}
        </div>
    );
}

// The day as a simple workflow: who is next, a yes that tells them you are on
// the way, then arrive and carry on to the next one.
export default function TodayRoute({ route }: { route: RouteView }) {
    const router = useRouter();
    const [busy, setBusy] = useState<string | null>(null);

    const run = async (key: string, work: () => Promise<{ success: boolean; error?: string; message?: string }>, success?: string) => {
        setBusy(key);
        // A dropped connection must not leave the buttons stuck.
        const result = await work().catch(() => ({ success: false, error: "No connection. Please try again.", message: undefined }));
        setBusy(null);

        if (!result.success) {
            toast.error(result.error ?? "Something went wrong.");
            return;
        }

        if (success ?? result.message) toast.success((success ?? result.message) as string);
        router.refresh();
    };

    const arrive = (id: string) => {
        const data = new FormData();
        data.set("taskId", id);

        return run(`start-${id}`, () => startTask(data), "Started. Add your before photos below.");
    };

    const { serving, onTheWay, next, later, doneToday } = route;
    const empty = !serving && !onTheWay && !next;

    return (
        <section aria-label="Today's route" className="rounded-2xl border border-amber-300/25 bg-amber-300/[0.04] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold tracking-tight">
                    <Truck className="h-5 w-5 text-amber-300" />
                    Today&apos;s route
                </h2>
                <p className="text-xs text-white/50">
                    {doneToday} done{next || onTheWay || serving ? ` · ${(serving ? 1 : 0) + (onTheWay ? 1 : 0) + (next ? 1 : 0) + later.length} to go` : ""}
                </p>
            </div>

            {empty ? (
                <p className="flex items-center gap-2 text-sm text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    {doneToday > 0 ? "All of today's pickups are done. Well done." : "Nothing is scheduled for you today."}
                </p>
            ) : serving ? (
                <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.15em] text-sky-300">Now at</p>
                    <p className="text-xl font-bold">{serving.name}</p>
                    <Where stop={serving} />
                    <Link href={`/employee/tasks#task-${serving.id}`} className="inline-block text-sm font-semibold text-amber-300 underline underline-offset-2">
                        Open this pickup to add photos and finish it
                    </Link>
                </div>
            ) : onTheWay ? (
                <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.15em] text-amber-300">On the way to</p>
                    <p className="text-xl font-bold">{onTheWay.name}</p>
                    <Where stop={onTheWay} />
                    <p className="text-xs text-white/50">
                        {onTheWay.canBeTold ? "They have an alert in their account. Call if they need to know now." : "No customer account is linked, so nobody was alerted."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <button className={primary} disabled={busy !== null} onClick={() => arrive(onTheWay.id)}>
                            {busy === `start-${onTheWay.id}` ? "Starting..." : "I've arrived: start the pickup"}
                        </button>
                        <button className={secondary} disabled={busy !== null} onClick={() => run(`clear-${onTheWay.id}`, () => clearOnTheWay(onTheWay.id), "Cancelled.")}>
                            Not going there now
                        </button>
                    </div>
                </div>
            ) : next ? (
                <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.15em] text-amber-300">Next</p>
                    <p className="text-xl font-bold">Is {next.name} next?</p>
                    <Where stop={next} />
                    <div className="flex flex-wrap gap-2">
                        <button className={primary} disabled={busy !== null} onClick={() => run(`go-${next.id}`, () => markOnTheWay(next.id))}>
                            <span className="inline-flex items-center gap-2">
                                <Navigation className="h-4 w-4" />
                                {busy === `go-${next.id}` ? "Saving..." : "Yes, I'm on my way"}
                            </span>
                        </button>
                        {later.length > 0 && (
                            <button className={secondary} disabled={busy !== null} onClick={() => run(`skip-${next.id}`, () => skipStop(next.id), "Moved to the end of your route.")}>
                                Skip for now
                            </button>
                        )}
                    </div>
                    <p className="text-xs text-white/45">
                        {next.canBeTold ? `Saying yes alerts ${next.name} that you are on your way.` : "No customer account is linked, so nobody will be alerted."}
                    </p>
                </div>
            ) : null}

            {later.length > 0 && !empty && (
                <div className="mt-5 border-t border-white/10 pt-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-white/45">Then</p>
                    <ol className="space-y-1.5 text-sm">
                        {later.map((stop, index) => (
                            <li key={stop.id} className="flex gap-3 text-white/70">
                                <span className="w-5 shrink-0 text-right text-white/35">{index + 1}.</span>
                                <span className="min-w-0">
                                    <span className="font-semibold text-white">{stop.name}</span>
                                    {stop.address ? <span className="text-white/45"> · {stop.address}</span> : null}
                                </span>
                            </li>
                        ))}
                    </ol>
                </div>
            )}
        </section>
    );
}
