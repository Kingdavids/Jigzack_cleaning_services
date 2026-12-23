// News and tips posts: shared types and the rules for what can be saved.
// Safe to import from both server and client code.

export const NEWS_CATEGORIES = { news: "News", tips: "Tips and hacks" } as const;
export type NewsCategory = keyof typeof NEWS_CATEGORIES;

export const isNewsCategory = (value: unknown): value is NewsCategory => typeof value === "string" && Object.hasOwn(NEWS_CATEGORIES, value);

export type NewsPost = {
    id: string;
    slug: string;
    title: string;
    summary: string;
    body: string;
    category: NewsCategory;
    source_name: string | null;
    source_url: string | null;
    published: boolean;
    published_at: string;
    // Added by supabase/news-images-2026-12.sql. Posts read before that has been
    // run have none of these.
    cover_image: string | null;
    cover_alt: string | null;
    notified_at: string | null;
};

// The columns every database has, and the ones the picture script adds.
export const NEWS_BASE_COLUMNS = "id, slug, title, summary, body, category, source_name, source_url, published, published_at";
export const NEWS_COLUMNS = `${NEWS_BASE_COLUMNS}, cover_image, cover_alt, notified_at`;

// A post as read with only the base columns, so the rest of the code sees one shape.
export const withPictureColumns = <T extends object>(row: T): T & Pick<NewsPost, "cover_image" | "cover_alt" | "notified_at"> => ({
    cover_image: null,
    cover_alt: null,
    notified_at: null,
    ...row,
});

// Postgres says 42703, and the API layer PGRST204, when a column is not there.
export const isMissingColumn = (error: { code?: string } | null | undefined) => error?.code === "42703" || error?.code === "PGRST204";

// Only pictures from our own site or from a secure address, so a post can never
// pull in something from a plain-http or script address.
export const isSafeImageUrl = (value: string) => /^https:\/\/[^\s()]+$/i.test(value) || /^\/images\/[A-Za-z0-9._\/-]+$/.test(value);

// The words people read per minute, for "3 min read".
export function readingMinutes(body: string) {
    const words = body.trim().split(/\s+/).filter(Boolean).length;

    return Math.max(1, Math.ceil(words / 200));
}

export function slugify(title: string) {
    const slug = title
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/['’]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 80)
        .replace(/^-+|-+$/g, "");

    return slug || "post";
}

export type BodyBlock = { type: "heading" | "paragraph"; text: string } | { type: "list"; items: string[] } | { type: "image"; src: string; alt: string };

// The writing rules an admin needs: a blank line starts a new paragraph, "## "
// makes a heading, lines starting "- " make a list and a line on its own like
// ![what the picture shows](https://...) puts a picture in. Everything is shown
// as text, so nothing typed can become markup.
const IMAGE_LINE = /^!\[([^\]]{0,160})\]\(([^)\s]+)\)$/;

export function bodyBlocks(body: string): BodyBlock[] {
    return body
        .replace(/\r\n?/g, "\n")
        .split(/\n\s*\n/)
        .map((block) => block.trim())
        .filter(Boolean)
        .map((block): BodyBlock => {
            const lines = block.split("\n").map((line) => line.trim());

            const image = lines.length === 1 ? IMAGE_LINE.exec(lines[0]) : null;
            if (image && isSafeImageUrl(image[2])) return { type: "image", src: image[2], alt: image[1].trim() };

            if (lines.every((line) => line.startsWith("- "))) return { type: "list", items: lines.map((line) => line.slice(2)) };
            if (block.startsWith("## ")) return { type: "heading", text: block.slice(3) };
            return { type: "paragraph", text: block };
        });
}

export type NewsInput = Pick<NewsPost, "title" | "summary" | "body" | "category" | "source_name" | "source_url" | "published" | "published_at" | "cover_image" | "cover_alt">;

// Reads the admin's form. `today` is used when no date was chosen.
export function readNewsForm(formData: FormData, today: string): { post: NewsInput; notify: boolean } | { error: string } {
    const text = (name: string) => String(formData.get(name) ?? "").trim();
    const title = text("title");
    const summary = text("summary");
    const body = text("body");
    const category = text("category");
    const sourceName = text("sourceName");
    const sourceUrl = text("sourceUrl");
    const date = text("date") || today;
    const coverImage = text("coverImage");
    const coverAlt = text("coverAlt");

    if (!title || !summary || !body) return { error: "Add a title, a short summary and the post itself." };
    if (title.length > 160) return { error: "Keep the title under 160 characters." };
    if (summary.length > 400) return { error: "Keep the summary under 400 characters." };
    if (body.length > 20_000) return { error: "That post is too long." };
    if (!isNewsCategory(category)) return { error: "Choose News or Tips and hacks." };
    if (sourceUrl && !/^https?:\/\/\S+$/i.test(sourceUrl)) return { error: "The source link must start with http:// or https://." };
    if (coverImage && !isSafeImageUrl(coverImage)) return { error: "The cover picture must be one you uploaded here, or a link starting with https://." };
    if (coverAlt.length > 160) return { error: "Keep the picture description under 160 characters." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { error: "Choose a valid date." };

    return {
        post: {
            title,
            summary,
            body,
            category,
            source_name: sourceName.slice(0, 120) || null,
            source_url: sourceUrl || null,
            published: formData.get("published") === "on",
            // Midday in Nigeria, so the date reads the same everywhere.
            published_at: `${date}T12:00:00+01:00`,
            cover_image: coverImage || null,
            cover_alt: coverImage ? coverAlt || null : null,
        },
        // Ring everyone's bell, once, when the post is shown on the site.
        notify: formData.get("notify") === "on",
    };
}
