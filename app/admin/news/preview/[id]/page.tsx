import Link from "next/link";
import { notFound } from "next/navigation";
import { requireDashboardAccess } from "@/lib/dashboard/requireDashboardAccess";
import { isFullAdmin } from "@/lib/auth/roles";
import { absoluteUrl } from "@/lib/seo";
import { loadPostById, loadPublishedPosts, pickRelated } from "@/lib/news-data";
import DashboardShell from "@/components/dashboard/DashboardShell";
import ArticleView from "@/components/news/ArticleView";
import { FeaturedStory } from "@/components/news/NewsCard";
import NewsRowActions from "@/components/dashboard/NewsRowActions";

// A mock of the finished post, built from the same pieces the public site uses,
// so what an admin sees here is what visitors will see. Drafts included. Nothing
// here is public: only signed-in admins reach it.
export default async function NewsPreviewPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const { profile, supabase, unreadCount } = await requireDashboardAccess("admin");

    const post = await loadPostById(supabase, id);
    if (!post) notFound();

    const related = pickRelated(await loadPublishedPosts(supabase, { limit: 12 }), post);
    const canWrite = isFullAdmin(profile);

    return (
        <DashboardShell role="admin" profileId={profile.id} title="Preview" subtitle="How this post will look to visitors." unreadCount={unreadCount}>
            <div className="space-y-8">
                <div className="flex flex-col gap-3 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm text-amber-100 sm:flex-row sm:items-center sm:justify-between">
                    <p>
                        <strong>{post.published ? "Published." : "Draft."}</strong>{" "}
                        {post.published ? "Visitors can already see this post. This is the same page." : "Visitors can't see this yet. Only signed-in admins can open this preview."}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        <Link href="/admin/news" className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold text-white/80 transition hover:bg-white/10">
                            Back to posts
                        </Link>
                        {canWrite && (
                            <>
                                <Link href={`/admin/news?edit=${post.id}#post-form`} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold text-white/80 transition hover:bg-white/10">
                                    Edit
                                </Link>
                                <NewsRowActions id={post.id} title={post.title} published={post.published} told={Boolean(post.notified_at)} publishOnly />
                            </>
                        )}
                    </div>
                </div>

                <section aria-label="On the News page" className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-white/45">On the News page</h2>
                    {/* Shown as the lead story. Its link is switched off, as a draft has no public page yet. */}
                    <div className="pointer-events-none text-white" aria-hidden="true">
                        <FeaturedStory post={post} />
                    </div>
                </section>

                <section aria-label="The post" className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-white/45">The post</h2>
                    <div className="rounded-3xl border border-white/10 bg-black/10 px-4 py-8 md:px-10 md:py-12">
                        <ArticleView post={post} related={related} url={absoluteUrl(`/news/${post.slug}`)} preview />
                    </div>
                </section>
            </div>
        </DashboardShell>
    );
}
