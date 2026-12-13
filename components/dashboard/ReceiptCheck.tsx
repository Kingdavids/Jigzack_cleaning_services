'use client';

import { useState } from "react";
import { CircleAlert, CircleCheck, CircleX, Sparkles } from "lucide-react";
import { checkInvoiceReceipt, checkRegistrationReceipt, type ReceiptCheckResult } from "@/app/admin/actions/ai";

const LOOK = {
    good: { icon: CircleCheck, colour: "text-emerald-300" },
    warn: { icon: CircleAlert, colour: "text-orange-300" },
    bad: { icon: CircleX, colour: "text-red-300" },
};

// "Check receipt": the AI reads the customer's proof of payment and points out
// what does not agree. The admin still confirms the payment.
export default function ReceiptCheck({ kind, id }: { kind: "invoice" | "registration"; id: string }) {
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<ReceiptCheckResult | null>(null);

    const run = async () => {
        setBusy(true);
        const answer = await (kind === "invoice" ? checkInvoiceReceipt(id) : checkRegistrationReceipt(id)).catch(
            (): ReceiptCheckResult => ({ success: false, error: "No connection. Please try again." })
        );
        setResult(answer);
        setBusy(false);
    };

    const reading = result?.success ? result.reading : null;
    const details = reading
        ? [
              reading.sender_name && `From ${reading.sender_name}`,
              reading.date && `dated ${reading.date}`,
              reading.reference && `reference ${reading.reference}`,
          ].filter(Boolean)
        : [];

    return (
        <div className="mt-2 text-sm">
            <button
                type="button"
                onClick={run}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold text-white/85 transition hover:bg-white/10 disabled:opacity-50"
            >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                {busy ? "Reading..." : result ? "Check again" : "Check receipt with AI"}
            </button>

            <div aria-live="polite">
                {result && !result.success && <p className="mt-2 text-xs text-red-300">{result.error}</p>}

                {result?.success && (
                    <div className="mt-2 space-y-1.5 rounded-xl border border-white/10 bg-black/20 p-3">
                        {result.flags.map((flag) => {
                            const { icon: Icon, colour } = LOOK[flag.tone];

                            return (
                                <p key={flag.text} className="flex items-start gap-2 text-xs text-white/80">
                                    <Icon className={`mt-px h-4 w-4 shrink-0 ${colour}`} aria-label={flag.tone === "good" ? "Matches" : "Check this"} />
                                    <span>{flag.text}</span>
                                </p>
                            );
                        })}
                        {details.length > 0 && <p className="text-xs text-white/50">{details.join(", ")}</p>}
                        <p className="text-xs text-white/40">The AI can misread, and receipts can be faked. Check your bank account before you confirm.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
