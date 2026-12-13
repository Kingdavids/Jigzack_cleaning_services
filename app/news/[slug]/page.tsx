import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { createClient } from "@/utils/supabase/server";
import { pageMetadata } from "@/lib/seo";
import { formatDate } from "@/lib/customer/billing";
import { NEWS_CATEGORIES, NEWS_COLUMNS, bodyBlocks, type NewsPost } from "@/lib/news";

type Props = { params: Promise<{ slug: string }> };

// Cached for the request, since the page and its title both ask.
const loadPost = cache(async (slug: string) => {
    const supabase = await createClient();
    const { data } = await supabase.from("news_posts").select(NEWS_COLUMNS).eq("slug", slug).eq("published", true).maybeSingle();

    return data as NewsPost | null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug } = await params;
    const post = await loadPost(slug);

    return post ? pageMetadata({ title: post.title, description: post.summary, path: `/news/${post.slug}` }) : { title: "Post not found" };
}

export default async function NewsPostPage({ params }: Props) {
    const { slug } = await params;
    const post = await loadPost(slug);
    if (!post) notFound();

    return (
        <main className="px-6 py-14 md:px-10 md:py-20">
            <article className="mx-auto max-w-3xl text-white">
                <Link href="/news" className="inline-flex items-center gap-2 text-sm font-semibold text-amber-300 hover:text-amber-200">
                    <ArrowLeft size={16} />
                    All news and tips
                </Link>
                <p className="mt-8 text-sm text-white/45">
                    {NEWS_CATEGORIES[post.category]} · {formatDate(post.published_at)}
                </p>
                <h1 className="mt-2 text-3xl font-black leading-tight tracking-tight md:text-4xl">{post.title}</h1>
                <p className="mt-4 text-lg leading-relaxed text-white/75">{post.summary}</p>

                <div className="mt-8 space-y-4 text-base leading-8 text-white/80">
                    {bodyBlocks(post.body).map((block, index) =>
                        block.type === "heading" ? (
                            <h2 key={index} className="pt-4 text-xl font-bold text-white">
                                {block.text}
                            </h2>
                        ) : block.type === "list" ? (
                            <ul key={index} className="list-disc space-y-2 pl-5 marker:text-amber-300">
                                {block.items.map((item, i) => (
                                    <li key={i}>{item}</li>
                                ))}
                            </ul>
                        ) : (
                            <p key={index} className="whitespace-pre-line">
                                {block.text}
                            </p>
                        )
                    )}
                </div>

                {post.source_url && (
                    <p className="mt-10 border-t border-white/10 pt-5 text-sm text-white/55">
                        Source:{" "}
                        <a href={post.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-amber-300 underline underline-offset-2">
                            {post.source_name ?? "Read the original"}
                            <ExternalLink size={14} />
                        </a>
                    </p>
                )}
            </article>
        </main>
    );
}
