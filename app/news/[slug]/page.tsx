import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { absoluteUrl, pageMetadata, SITE } from "@/lib/seo";
import { loadPublishedPost, loadPublishedPosts, pickRelated } from "@/lib/news-data";
import JsonLd from "@/components/JsonLd";
import ArticleView from "@/components/news/ArticleView";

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

    const related = pickRelated(await loadPublishedPosts(await createClient(), { limit: 12 }), post);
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

            <ArticleView post={post} related={related} url={url} />
        </main>
    );
}
