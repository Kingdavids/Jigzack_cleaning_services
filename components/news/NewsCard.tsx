import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatDate } from "@/lib/customer/billing";
import { NEWS_CATEGORIES, readingMinutes, type NewsPost } from "@/lib/news";
import NewsCover from "@/components/news/NewsCover";

const chip = (category: NewsPost["category"]) =>
    `inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
        category === "tips" ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-300"
    }`;

// The lead story: a big picture beside the headline.
export function FeaturedStory({ post }: { post: NewsPost }) {
    return (
        <Link
            href={`/news/${post.slug}`}
            className="group grid gap-6 rounded-3xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-amber-300/40 hover:bg-white/[0.05] md:grid-cols-2 md:p-6"
        >
            <NewsCover post={post} priority className="md:aspect-[4/3]" />
            <div className="flex flex-col justify-center">
                <div className="flex flex-wrap items-center gap-3 text-xs text-white/50">
                    <span className={chip(post.category)}>{NEWS_CATEGORIES[post.category]}</span>
                    <span>{formatDate(post.published_at)}</span>
                    <span>{readingMinutes(post.body)} min read</span>
                </div>
                <h2 className="mt-4 text-2xl font-black leading-tight tracking-tight md:text-3xl">{post.title}</h2>
                <p className="mt-3 text-base leading-relaxed text-white/70">{post.summary}</p>
                {post.source_name && <p className="mt-4 text-xs text-white/45">Source: {post.source_name}</p>}
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-amber-300">
                    Read the story <ArrowRight size={16} className="transition group-hover:translate-x-1" aria-hidden="true" />
                </span>
            </div>
        </Link>
    );
}

export default function NewsCard({ post }: { post: NewsPost }) {
    return (
        <Link
            href={`/news/${post.slug}`}
            className="group flex h-full flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-3 transition hover:border-amber-300/40 hover:bg-white/[0.06]"
        >
            <NewsCover post={post} />
            <div className="flex flex-1 flex-col px-2 pb-2 pt-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/50">
                    <span className={chip(post.category)}>{NEWS_CATEGORIES[post.category]}</span>
                    <span>{formatDate(post.published_at)}</span>
                </div>
                <h3 className="mt-3 line-clamp-3 text-lg font-bold leading-snug">{post.title}</h3>
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-white/65">{post.summary}</p>
                <span className="mt-auto flex items-center justify-between pt-4 text-xs text-white/45">
                    {readingMinutes(post.body)} min read
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                        Read <ArrowRight size={14} className="transition group-hover:translate-x-1" aria-hidden="true" />
                    </span>
                </span>
            </div>
        </Link>
    );
}
