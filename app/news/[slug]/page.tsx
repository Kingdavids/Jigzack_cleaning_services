import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { createClient } from "@/utils/supabase/server";
import { absoluteUrl, pageMetadata, SITE } from "@/lib/seo";
import { formatDate } from "@/lib/customer/billing";
import { NEWS_CATEGORIES, readingMinutes } from "@/lib/news";
import { loadPublishedPost, loadPublishedPosts } from "@/lib/news-data";
import JsonLd from "@/components/JsonLd";
import NewsCard from "@/components/news/NewsCard";
import NewsCover from "@/components/news/NewsCover";
import ArticleBody from "@/components/news/ArticleBody";
import ShareLinks from "@/components/news/ShareLinks";

type Props = { params: Promise<{ slug: string }> };

// Cached for the request, since the page and its title both ask.
const loadPost = cache(async (slug: string) => loadPublishedPost(await createClient(), slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug } = await params;
    const post = await loadPost(slug);

    return post
        ? pageMetadata({ title: post.title, description: post.summary, path: `/news/${post.slug}`, image: post.cover_image ?? undefined, type: "article", publishedTime: post.published_at })
        : { title: "Post not found" };
}

export default async function NewsPostPage({ params }: Props) {
    const { slug } = await params;
    const post = await loadPost(slug);
    if (!post) notFound();

    // More to read: the same kind of post first, then the latest of the rest.
    const others = (await loadPublishedPosts(await createClient(), { limit: 12 })).filter((p) => p.id !== post.id);
    const related = [...others.filter((p) => p.category === post.category), ...others.filter((p) => p.category !== post.category)].slice(0, 3);
    const url = absoluteUrl(`/news/${post.slug}`);

    return (
        <main className="px-6 py-14 md:px-10 md:py-20">
            <JsonLd
                data={{
                    "@context": "https://schema.org",
                    "@type": "NewsArticle",
                    headline: post.title,
                    description: post.summary,
                    datePublished: post.published_at,
                    mainEntityOfPage: url,
                    ...(post.cover_image ? { image: [post.cover_image.startsWith("/") ? absoluteUrl(post.cover_image) : post.cover_image] } : {}),
                    author: { "@type": "Organization", name: SITE.name },
                    publisher: { "@type": "Organization", name: SITE.name },
                }}
            />

            <article className="mx-auto max-w-3xl text-white">
                <Link href="/news" className="inline-flex items-center gap-2 text-sm font-semibold text-amber-300 hover:text-amber-200">
                    <ArrowLeft size={16} />
                    All news and tips
                </Link>

                <p className="mt-8 text-xs font-bold uppercase tracking-[0.16em] text-amber-300">{NEWS_CATEGORIES[post.category]}</p>
                <h1 className="mt-2 text-3xl font-black leading-tight tracking-tight md:text-5xl">{post.title}</h1>
                <p className="mt-4 text-lg leading-relaxed text-white/70 md:text-xl">{post.summary}</p>

                <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-white/10 py-3 text-sm text-white/50">
                    <span>By {SITE.shortName}</span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={post.published_at}>{formatDate(post.published_at)}</time>
                    <span aria-hidden="true">·</span>
                    <span>{readingMinutes(post.body)} min read</span>
                </p>

                {post.cover_image && (
                    <figure className="mt-8">
                        <NewsCover post={post} priority />
                    </figure>
                )}

                <div className="mt-8">
                    <ArticleBody body={post.body} />
                </div>

                {post.source_url && (
                    <p className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/60">
                        This story is our own summary. Read the original report at{" "}
                        <a href={post.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-amber-300 underline underline-offset-2">
                            {post.source_name ?? "the source"}
                            <ExternalLink size={14} />
                        </a>
                        .
                    </p>
                )}

                <div className="mt-8 border-t border-white/10 pt-6">
                    <ShareLinks url={url} title={post.title} />
                </div>
            </article>

            {related.length > 0 && (
                <section aria-label="More to read" className="mx-auto mt-16 max-w-6xl text-white">
                    <h2 className="mb-4 text-sm font-bold uppercase tracking-[0.14em] text-white/45">More to read</h2>
                    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {related.map((item) => (
                            <li key={item.id}>
                                <NewsCard post={item} />
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </main>
    );
}
