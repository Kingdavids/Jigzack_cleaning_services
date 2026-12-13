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
};

export const NEWS_COLUMNS = "id, slug, title, summary, body, category, source_name, source_url, published, published_at";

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

export type BodyBlock = { type: "heading" | "paragraph"; text: string } | { type: "list"; items: string[] };

// The writing rules an admin needs: a blank line starts a new paragraph, "## "
// makes a heading and lines starting "- " make a list. Everything is shown as
// text, so nothing typed can become markup.
export function bodyBlocks(body: string): BodyBlock[] {
    return body
        .replace(/\r\n?/g, "\n")
        .split(/\n\s*\n/)
        .map((block) => block.trim())
        .filter(Boolean)
        .map((block): BodyBlock => {
            const lines = block.split("\n").map((line) => line.trim());

            if (lines.every((line) => line.startsWith("- "))) return { type: "list", items: lines.map((line) => line.slice(2)) };
            if (block.startsWith("## ")) return { type: "heading", text: block.slice(3) };
            return { type: "paragraph", text: block };
        });
}

export type NewsInput = Pick<NewsPost, "title" | "summary" | "body" | "category" | "source_name" | "source_url" | "published" | "published_at">;

// Reads the admin's form. `today` is used when no date was chosen.
export function readNewsForm(formData: FormData, today: string): { post: NewsInput } | { error: string } {
    const text = (name: string) => String(formData.get(name) ?? "").trim();
    const title = text("title");
    const summary = text("summary");
    const body = text("body");
    const category = text("category");
    const sourceName = text("sourceName");
    const sourceUrl = text("sourceUrl");
    const date = text("date") || today;

    if (!title || !summary || !body) return { error: "Add a title, a short summary and the post itself." };
    if (title.length > 160) return { error: "Keep the title under 160 characters." };
    if (summary.length > 400) return { error: "Keep the summary under 400 characters." };
    if (body.length > 20_000) return { error: "That post is too long." };
    if (!isNewsCategory(category)) return { error: "Choose News or Tips and hacks." };
    if (sourceUrl && !/^https?:\/\/\S+$/i.test(sourceUrl)) return { error: "The source link must start with http:// or https://." };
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
        },
    };
}
