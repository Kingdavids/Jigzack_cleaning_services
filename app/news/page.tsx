import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import { pageMetadata } from "@/lib/seo";
import { formatDate } from "@/lib/customer/billing";
import { NEWS_CATEGORIES, NEWS_COLUMNS, isNewsCategory, type NewsPost } from "@/lib/news";

export const metadata: Metadata = pageMetadata({
    title: "Waste News and Tips",
    description: "Waste management news from Nigeria, with practical tips and hacks for keeping homes and businesses clean.",
    path: "/news",
});

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
    const { category: requested } = await searchParams;
    const category = isNewsCategory(requested) ? requested : null;

    const supabase = await createClient();
    let query = supabase.from("news_posts").select(NEWS_COLUMNS).eq("published", true).order("published_at", { ascending: false }).limit(60);
    if (category) query = query.eq("category", category);

    // An error (the table not being there yet) shows the same as no posts.
    const { data } = await query;
    const posts = (data ?? []) as NewsPost[];

    const chip = (active: boolean) =>
        `inline-flex min-h-10 items-center rounded-full border px-4 text-sm transition ${
            active ? "border-amber-400 bg-amber-400 font-semibold text-black" : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
        }`;

    return (
        <main className="px-6 py-14 md:px-10 md:py-20">
            <div className="mx-auto max-w-5xl text-white">
                <h1 className="text-3xl font-black tracking-tight md:text-4xl">
                    Waste news and tips<span className="text-amber-300">.</span>
                </h1>
                <p className="mt-3 max-w-2xl text-white/65">What is happening with waste in Nigeria, and simple ways to keep your home or business clean.</p>

                <nav aria-label="Filter posts" className="mt-8 flex flex-wrap gap-2">
                    <Link href="/news" aria-current={category ? undefined : "page"} className={chip(!category)}>
                        All
                    </Link>
                    {Object.entries(NEWS_CATEGORIES).map(([value, label]) => (
                        <Link key={value} href={`/news?category=${value}`} aria-current={category === value ? "page" : undefined} className={chip(category === value)}>
                            {label}
                        </Link>
                    ))}
                </nav>

                {posts.length === 0 ? (
                    <p className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-white/60">Nothing has been posted here yet.</p>
                ) : (
                    <ul className="mt-8 grid gap-4 md:grid-cols-2">
                        {posts.map((post) => (
                            <li key={post.id}>
                                <Link
                                    href={`/news/${post.slug}`}
                                    className="flex h-full flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-amber-300/40 hover:bg-white/[0.06]"
                                >
                                    <span className="text-xs font-semibold text-amber-300">
                                        {NEWS_CATEGORIES[post.category]} · <span className="text-white/45">{formatDate(post.published_at)}</span>
                                    </span>
                                    <span className="mt-2 text-lg font-bold leading-snug">{post.title}</span>
                                    <span className="mt-2 text-sm leading-relaxed text-white/65">{post.summary}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </main>
    );
}
