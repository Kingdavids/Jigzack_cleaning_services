import Link from "next/link";

export type StripItem = {
    label: string;
    value: string;
    detail?: string;
    href: string;
    // Draws attention to a number that needs someone to act on it.
    alert?: boolean;
};

// Several small figures in one card, each opening the page behind it.
export default function StatStrip({ items, label }: { items: StripItem[]; label: string }) {
    return (
        <section aria-label={label} className="flex flex-wrap rounded-2xl border border-white/10 bg-white/[0.04]">
            {items.map((item) => (
                <Link key={item.label} href={item.href} className="min-w-0 flex-1 basis-40 rounded-2xl px-5 py-4 text-sm transition hover:bg-white/[0.05]">
                    <p className="text-white/65">{item.label}</p>
                    <p className={`text-2xl font-bold ${item.alert ? "text-amber-300" : "text-white"}`}>{item.value}</p>
                    {item.detail && <p className="text-white/45">{item.detail}</p>}
                </Link>
            ))}
        </section>
    );
}
