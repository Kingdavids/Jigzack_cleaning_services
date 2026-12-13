import Link from "next/link";
import { requireDashboardAccess } from "@/lib/dashboard/requireDashboardAccess";
import { isFullAdmin } from "@/lib/auth/roles";
import { formatDate } from "@/lib/customer/billing";
import DashboardShell from "@/components/dashboard/DashboardShell";
import SectionCard from "@/components/dashboard/SectionCard";
import NewsForm from "@/components/dashboard/NewsForm";
import NewsRowActions from "@/components/dashboard/NewsRowActions";
import { NEWS_CATEGORIES, NEWS_COLUMNS, type NewsPost } from "@/lib/news";

export default async function AdminNewsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
    const { edit } = await searchParams;
    const { profile, supabase, unreadCount } = await requireDashboardAccess("admin");

    const { data, error } = await supabase.from("news_posts").select(NEWS_COLUMNS).order("published_at", { ascending: false }).limit(200);
    const posts = (data ?? []) as NewsPost[];
    const editing = posts.find((post) => post.id === edit);
    const canWrite = isFullAdmin(profile);

    return (
        <DashboardShell role="admin" profileId={profile.id} title="News" subtitle="News and tips shown on the public website." unreadCount={unreadCount}>
            <div className="space-y-6">
                {error && (
                    <p className="rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">
                        News isn&apos;t set up yet. Run <code>supabase/news-2026-12.sql</code> in the Supabase SQL editor, then reload this page.
                    </p>
                )}

                <SectionCard title="Posts" description="Only published posts can be seen by visitors.">
                    {posts.length === 0 ? (
                        <p className="text-sm text-white/55">No posts yet.</p>
                    ) : (
                        <ul className="space-y-2">
                            {posts.map((post) => (
                                <li key={post.id} className="flex flex-col gap-3 rounded-xl border border-white/10 bg-black/20 p-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="min-w-0 text-sm">
                                        <p className="font-semibold">{post.title}</p>
                                        <p className="text-xs text-white/55">
                                            {NEWS_CATEGORIES[post.category]} · {formatDate(post.published_at)} ·{" "}
                                            {post.published ? (
                                                <Link href={`/news/${post.slug}`} className="text-emerald-300 underline underline-offset-2">
                                                    Published, view it
                                                </Link>
                                            ) : (
                                                <span className="text-amber-300">Draft</span>
                                            )}
                                        </p>
                                    </div>
                                    {canWrite && <NewsRowActions id={post.id} title={post.title} published={post.published} />}
                                </li>
                            ))}
                        </ul>
                    )}
                </SectionCard>

                {canWrite && (
                    <SectionCard id="post-form" title={editing ? "Edit post" : "Write a post"} description="Use your own words and link to where a story came from.">
                        {editing && (
                            <Link href="/admin/news" className="mb-3 inline-block text-sm font-semibold text-amber-300 underline underline-offset-2">
                                Cancel and write a new one
                            </Link>
                        )}
                        {/* The key remounts the fields when a different post is opened. */}
                        <NewsForm key={editing?.id ?? "new"} post={editing} />
                    </SectionCard>
                )}
            </div>
        </DashboardShell>
    );
}
