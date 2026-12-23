import type { SupabaseClient } from "@supabase/supabase-js";
import { NEWS_BASE_COLUMNS, NEWS_COLUMNS, isMissingColumn, withPictureColumns, type NewsCategory, type NewsPost } from "@/lib/news";

// Reading news posts. Asks for the picture columns, and if the database does not
// have them yet (supabase/news-images-2026-12.sql not run) asks again without
// them, so the News page keeps working through the change.

type Row = Record<string, unknown>;

// A failed read is written to the server log, so an empty News page can be traced.
function report(error: { code?: string; message?: string } | null) {
    if (error) console.error("news read error:", error.code, error.message);
}

async function withFallback<T>(run: (columns: string) => PromiseLike<{ data: T | null; error: { code?: string; message?: string } | null }>) {
    const full = await run(NEWS_COLUMNS);
    if (!isMissingColumn(full.error)) {
        report(full.error);
        return full.data;
    }

    const base = await run(NEWS_BASE_COLUMNS);
    report(base.error);
    return base.data;
}

const asPosts = (rows: Row[] | null) => ((rows ?? []) as Row[]).map((row) => withPictureColumns(row) as unknown as NewsPost);

export async function loadPublishedPosts(supabase: SupabaseClient, options: { category?: NewsCategory | null; limit?: number } = {}) {
    const rows = await withFallback<Row[]>((columns) => {
        let query = supabase.from("news_posts").select(columns).eq("published", true).order("published_at", { ascending: false }).limit(options.limit ?? 60);
        if (options.category) query = query.eq("category", options.category);

        return query as unknown as PromiseLike<{ data: Row[] | null; error: { code?: string } | null }>;
    });

    return asPosts(rows);
}

export async function loadPublishedPost(supabase: SupabaseClient, slug: string) {
    const row = await withFallback<Row>((columns) => supabase.from("news_posts").select(columns).eq("slug", slug).eq("published", true).maybeSingle() as unknown as PromiseLike<{ data: Row | null; error: { code?: string } | null }>);

    return row ? (withPictureColumns(row) as unknown as NewsPost) : null;
}

// One post by its id, drafts included, for the admin preview. Only admins can
// read drafts, so the database refuses anyone else.
export async function loadPostById(supabase: SupabaseClient, id: string) {
    const row = await withFallback<Row>((columns) => supabase.from("news_posts").select(columns).eq("id", id).maybeSingle() as unknown as PromiseLike<{ data: Row | null; error: { code?: string; message?: string } | null }>);

    return row ? (withPictureColumns(row) as unknown as NewsPost) : null;
}

// What to read next: posts of the same kind first, then the latest of the rest.
export function pickRelated(posts: NewsPost[], current: NewsPost, count = 3) {
    const others = posts.filter((p) => p.id !== current.id);

    return [...others.filter((p) => p.category === current.category), ...others.filter((p) => p.category !== current.category)].slice(0, count);
}

// For the admin list: drafts too.
export async function loadAllPosts(supabase: SupabaseClient) {
    const rows = await withFallback<Row[]>((columns) => supabase.from("news_posts").select(columns).order("published_at", { ascending: false }).limit(200) as unknown as PromiseLike<{ data: Row[] | null; error: { code?: string } | null }>);

    return asPosts(rows);
}
