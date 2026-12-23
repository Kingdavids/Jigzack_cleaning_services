import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import { pageMetadata } from "@/lib/seo";
import { NEWS_CATEGORIES, isNewsCategory } from "@/lib/news";
import { loadPublishedPosts } from "@/lib/news-data";
import NewsCard, { FeaturedStory } from "@/components/news/NewsCard";

export const metadata: Metadata = pageMetadata({
    title: "Waste News and Tips",
    description: "Waste management news from Nigeria, with practical tips and hacks for keeping homes and businesses clean.",
    path: "/news",
});

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
    const { category: requested } = await searchParams;
    const category = isNewsCategory(requested) ? requested : null;

    const supabase = await createClient();
    // An error (the table not being there yet) shows the same as no posts.
    const posts = await loadPublishedPosts(supabase, { category });
    const [lead, ...rest] = posts;

    const chip = (active: boolean) =>
        `inline-flex min-h-10 items-center rounded-full border px-4 text-sm transition ${
            active ? "border-amber-400 bg-amber-400 font-semibold text-black" : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
        }`;

    return (
        <main className="px-6 py-14 md:px-10 md:py-20">
            <div className="mx-auto max-w-6xl text-white">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">The Jigzack newsroom</p>
                <h1 className="mt-2 text-3xl font-black tracking-tight md:text-5xl">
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

                {!lead ? (
                    <p className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-white/60">Nothing has been posted here yet.</p>
                ) : (
                    <div className="mt-8 space-y-8">
                        <FeaturedStory post={lead} />

                        {rest.length > 0 && (
                            <section aria-label="More stories">
                                <h2 className="mb-4 text-sm font-bold uppercase tracking-[0.14em] text-white/45">Earlier</h2>
                                <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                                    {rest.map((post) => (
                                        <li key={post.id}>
                                            <NewsCard post={post} />
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>
                )}
            </div>
        </main>
    );
}
