'use client';

import { useEffect, useState } from "react";
import { Send } from "lucide-react";
import ConfirmDialog from "@/components/dashboard/ConfirmDialog";
import { connectTelegram, disconnectTelegram, getTelegramStatus } from "@/app/admin/actions/telegram";

export type TelegramStatus = { ready: boolean; connected: boolean; name: string | null };

// "Connect Telegram": one tap opens the bot, and tapping Start there finishes it.
export default function TelegramCard({ initial }: { initial: TelegramStatus }) {
    const [status, setStatus] = useState(initial);
    const [link, setLink] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // A slip of the finger on Disconnect asks first.
    const [asking, setAsking] = useState(false);

    // Waiting for Start to be tapped in Telegram.
    useEffect(() => {
        if (!link || status.connected) return;

        const timer = setInterval(async () => {
            const latest = await getTelegramStatus().catch(() => null);
            if (latest?.connected) setStatus(latest);
        }, 3000);

        return () => clearInterval(timer);
    }, [link, status.connected]);

    const connect = async () => {
        setBusy(true);
        setError(null);

        // Opened before asking for the link, or the browser blocks it as a pop-up.
        const tab = window.open("about:blank", "_blank");
        const result = await connectTelegram().catch(() => ({ success: false as const, error: "No connection. Please try again." }));

        if (result.success) {
            if (tab) {
                tab.opener = null;
                tab.location.href = result.url;
            }
            setLink(result.url);
        } else {
            tab?.close();
            setError(result.error);
        }
        setBusy(false);
    };

    const disconnect = async () => {
        setBusy(true);
        setError(null);

        const result = await disconnectTelegram().catch(() => ({ success: false }));
        setAsking(false);

        if (result.success) {
            setStatus({ ...status, connected: false, name: null });
            setLink(null);
        } else setError("Could not disconnect. Please try again.");
        setBusy(false);
    };

    return (
        <section aria-label="Telegram" className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-base font-bold tracking-tight">
                        <Send className="h-4 w-4 text-amber-300" />
                        {status.connected ? "Telegram connected" : "Get alerts on your phone"}
                    </h2>
                    <p className="mt-1 text-sm text-white/60">
                        {!status.ready
                            ? "Not set up yet: run supabase/telegram-2026-12.sql in Supabase."
                            : status.connected
                              ? `Alerts and the daily briefing go to ${status.name ?? "your phone"}.`
                              : "Alerts, the daily briefing and answers to your questions, on Telegram."}
                    </p>
                </div>

                {status.ready && (
                    <button
                        type="button"
                        onClick={status.connected ? () => setAsking(true) : connect}
                        disabled={busy}
                        className={
                            status.connected
                                ? "rounded-lg border border-white/15 px-4 py-2 text-xs font-bold text-white/85 transition hover:bg-white/10 disabled:opacity-60"
                                : "rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-black transition hover:bg-amber-300 disabled:opacity-60"
                        }
                    >
                        {busy ? "One moment..." : status.connected ? "Disconnect" : "Connect Telegram"}
                    </button>
                )}
            </div>

            <ConfirmDialog
                open={asking}
                title="Disconnect Telegram?"
                confirmLabel="Yes, disconnect"
                cancelLabel="Keep it connected"
                tone="danger"
                busy={busy}
                onConfirm={disconnect}
                onCancel={() => setAsking(false)}
            >
                <p>You will stop getting alerts and the daily briefing on {status.name ?? "your phone"}, and the assistant will stop answering you there. You can connect again at any time.</p>
            </ConfirmDialog>

            <div aria-live="polite">
                {error && <p className="mt-3 text-sm text-red-300">{error}</p>}

                {link && !status.connected && (
                    <p className="mt-3 text-sm text-white/80">
                        Tap <strong>Start</strong> in Telegram to finish. If it did not open,{" "}
                        <a href={link} target="_blank" rel="noopener noreferrer" className="font-bold text-amber-300 underline">
                            open it here
                        </a>
                        . The link works once, for 15 minutes.
                    </p>
                )}
            </div>
        </section>
    );
}
