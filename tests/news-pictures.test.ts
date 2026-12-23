import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NEWS_BASE_COLUMNS, NEWS_COLUMNS, bodyBlocks, isMissingColumn, isSafeImageUrl, readNewsForm, readingMinutes, withPictureColumns } from "@/lib/news";
import { loadAllPosts, loadPublishedPost, loadPublishedPosts } from "@/lib/news-data";

const form = (fields: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries({ title: "Title", summary: "Summary", body: "Body", category: "news", ...fields })) data.set(key, value);
    return data;
};

describe("pictures in news posts", () => {
    it("accepts our own pictures and secure links, and nothing else", () => {
        for (const ok of ["https://example.supabase.co/storage/v1/object/public/news-images/a.jpg", "/images/field/truck-side.jpg"]) expect(isSafeImageUrl(ok), ok).toBe(true);
        for (const bad of ["http://example.com/a.jpg", "javascript:alert(1)", "data:image/png;base64,AAAA", "//evil.com/a.jpg", "/images/../secret.jpg ", "https://x.com/a b.jpg", "https://x.com/a(1).jpg"]) expect(isSafeImageUrl(bad), bad).toBe(false);
    });

    it("puts a picture on its own line into the post, with its description", () => {
        expect(bodyBlocks("Before.\n\n![A crew at work](https://x.com/a.jpg)\n\nAfter.")).toEqual([
            { type: "paragraph", text: "Before." },
            { type: "image", src: "https://x.com/a.jpg", alt: "A crew at work" },
            { type: "paragraph", text: "After." },
        ]);
        expect(bodyBlocks("![](/images/field/truck-side.jpg)")).toEqual([{ type: "image", src: "/images/field/truck-side.jpg", alt: "" }]);
    });

    it("leaves an unsafe picture address, or a picture inside a sentence, as plain text", () => {
        expect(bodyBlocks("![x](javascript:alert(1))")[0]).toMatchObject({ type: "paragraph" });
        expect(bodyBlocks("![x](http://x.com/a.jpg)")[0]).toMatchObject({ type: "paragraph" });
        expect(bodyBlocks("See ![x](https://x.com/a.jpg) here")[0]).toMatchObject({ type: "paragraph" });
    });

    it("counts a reading time of at least one minute", () => {
        expect(readingMinutes("a few words")).toBe(1);
        expect(readingMinutes("word ".repeat(450))).toBe(3);
    });

    it("reads the cover picture and the bell option from the form", () => {
        expect(readNewsForm(form({ coverImage: "https://x.com/a.jpg", coverAlt: "A truck", notify: "on", published: "on" }), "2026-03-04")).toMatchObject({
            post: { cover_image: "https://x.com/a.jpg", cover_alt: "A truck" },
            notify: true,
        });
        expect(readNewsForm(form({}), "2026-03-04")).toMatchObject({ post: { cover_image: null, cover_alt: null }, notify: false });
        // A description with no picture is dropped.
        expect(readNewsForm(form({ coverAlt: "orphan" }), "2026-03-04")).toMatchObject({ post: { cover_image: null, cover_alt: null } });
    });

    it("refuses an unsafe cover picture and a very long description", () => {
        expect(readNewsForm(form({ coverImage: "javascript:alert(1)" }), "2026-03-04")).toHaveProperty("error");
        expect(readNewsForm(form({ coverImage: "https://x.com/a.jpg", coverAlt: "x".repeat(161) }), "2026-03-04")).toHaveProperty("error");
    });
});

// A stand-in for the database client that answers like Postgres does before and
// after supabase/news-images-2026-12.sql has been run.
function fakeClient(hasPictureColumns: boolean) {
    const asked: string[] = [];
    const row = { id: "1", slug: "a", title: "A", summary: "S", body: "B", category: "news", source_name: null, source_url: null, published: true, published_at: "2026-12-01T12:00:00+01:00" };
    const result = (columns: string, one: boolean) => {
        asked.push(columns);
        if (!hasPictureColumns && columns.includes("cover_image")) return { data: null, error: { code: "42703" } };
        const data = hasPictureColumns ? { ...row, cover_image: "/images/field/truck-side.jpg", cover_alt: "A truck", notified_at: null } : row;
        return { data: one ? data : [data], error: null };
    };
    const query = (columns: string) => {
        const chain: Record<string, unknown> = {};
        for (const name of ["eq", "order", "limit"]) chain[name] = () => chain;
        chain.maybeSingle = () => Promise.resolve(result(columns, true));
        chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result(columns, false)).then(resolve);
        return chain;
    };

    return { asked, client: { from: () => ({ select: query }) } as never };
}

describe("reading posts before and after the picture script is run", () => {
    it("asks for the picture columns first", async () => {
        const { client, asked } = fakeClient(true);
        const posts = await loadPublishedPosts(client);

        expect(asked).toEqual([NEWS_COLUMNS]);
        expect(posts[0]).toMatchObject({ cover_image: "/images/field/truck-side.jpg", cover_alt: "A truck" });
    });

    it("falls back to the old columns, and gives every post empty pictures, when the script has not been run", async () => {
        for (const load of [(c: never) => loadPublishedPosts(c), (c: never) => loadAllPosts(c)]) {
            const { client, asked } = fakeClient(false);
            const posts = await load(client);

            expect(asked).toEqual([NEWS_COLUMNS, NEWS_BASE_COLUMNS]);
            expect(posts).toHaveLength(1);
            expect(posts[0]).toMatchObject({ title: "A", cover_image: null, cover_alt: null, notified_at: null });
        }

        const { client } = fakeClient(false);
        expect(await loadPublishedPost(client, "a")).toMatchObject({ slug: "a", cover_image: null });
    });

    it("tells a missing column from any other error", () => {
        expect(isMissingColumn({ code: "42703" })).toBe(true);
        expect(isMissingColumn({ code: "PGRST204" })).toBe(true);
        expect(isMissingColumn({ code: "42P01" })).toBe(false);
        expect(isMissingColumn(null)).toBe(false);
        expect(withPictureColumns({ id: "x" })).toEqual({ id: "x", cover_image: null, cover_alt: null, notified_at: null });
    });
});

describe("the picture and bell script", () => {
    const script = readFileSync("supabase/news-images-2026-12.sql", "utf8").replace(/\r\n/g, "\n");
    const schema = readFileSync("supabase/schema.sql", "utf8").replace(/\r\n/g, "\n");

    it("is copied into schema.sql, so a fresh project gets it too", () => {
        const body = script.replace(/\nselect 'done' as result;\n$/, "\n").trim();
        expect(schema).toContain(body);
    });

    it("lets only full admins add pictures and announce, and announces a post once", () => {
        expect(script).toMatch(/news_images_admin_upload[\s\S]*public\.is_admin\(\)/);
        expect(script).toMatch(/if not public\.is_admin\(\) then/);
        expect(script).toMatch(/if v_post\.notified_at is not null then\s+return 0;/);
        expect(script).toMatch(/revoke execute on function public\.announce_news_post\(uuid\) from public, anon;/);
        expect(script).toMatch(/where p\.status = 'approved'/);
    });
});

describe("the draft posts script", () => {
    const script = readFileSync("supabase/news-posts-2026-12-22.sql", "utf8");

    it("only uses pictures that are in the site's images folder", () => {
        const paths = [...new Set(script.match(/\/images\/field\/[A-Za-z0-9._-]+\.jpg/g) ?? [])];

        expect(paths.length).toBeGreaterThan(3);
        for (const path of paths) expect(existsSync(`public${path}`), path).toBe(true);
    });

    it("adds its new posts as drafts and ends with the done line", () => {
        const inserted = script.slice(script.indexOf("insert into public.news_posts"));

        expect(inserted).not.toMatch(/\btrue,\s*'2026-12/);
        expect(script.trimEnd().endsWith("select 'done' as result;")).toBe(true);
    });
});
