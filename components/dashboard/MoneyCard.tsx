import Link from "next/link";
import type { ReactNode } from "react";

const TONES = { plain: "text-white", owed: "text-amber-300", gain: "text-emerald-300", loss: "text-red-300" };

// One headline amount with what makes it up underneath. The whole card opens its page.
export default function MoneyCard({
    label,
    value,
    href,
    tone = "plain",
    lines = [],
    children,
    className = "block",
}: {
    label: string;
    value: string;
    href: string;
    tone?: keyof typeof TONES;
    lines?: { label: string; value: string }[];
    children?: ReactNode;
    // How it displays, for a card that only shows on some screen sizes.
    className?: string;
}) {
    return (
        <Link href={href} className={`${className} space-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-white/20 hover:bg-white/[0.06]`}>
            <p className="text-sm font-semibold text-white/65">{label}</p>
            <p className={`text-3xl font-bold tracking-tight ${TONES[tone]}`}>{value}</p>
            {lines.map((line) => (
                <p key={line.label} className="flex justify-between gap-3 text-sm text-white/65">
                    {line.label}
                    <span className="shrink-0 text-white">{line.value}</span>
                </p>
            ))}
            {children && <p className="text-sm text-white/45">{children}</p>}
        </Link>
    );
}
