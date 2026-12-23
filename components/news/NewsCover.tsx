import { Lightbulb, Newspaper } from "lucide-react";
import { NEWS_CATEGORIES, type NewsPost } from "@/lib/news";

type Cover = Pick<NewsPost, "category" | "cover_image" | "cover_alt">;

// A post's picture, always the same 16:9 shape so cards line up. A post with no
// picture gets a plain tile with its type on it instead of a gap.
export default function NewsCover({ post, priority = false, className = "" }: { post: Cover; priority?: boolean; className?: string }) {
    const Icon = post.category === "tips" ? Lightbulb : Newspaper;

    return (
        <div className={`relative aspect-[16/9] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] ${className}`}>
            {post.cover_image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={post.cover_image}
                    alt={post.cover_alt ?? ""}
                    loading={priority ? "eager" : "lazy"}
                    decoding="async"
                    className="h-full w-full object-cover object-center transition duration-500 group-hover:scale-[1.03]"
                />
            ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-amber-400/20 via-transparent to-transparent text-amber-300">
                    <Icon size={34} aria-hidden="true" />
                    <span className="text-xs font-semibold uppercase tracking-[0.14em]">{NEWS_CATEGORIES[post.category]}</span>
                </div>
            )}
        </div>
    );
}
