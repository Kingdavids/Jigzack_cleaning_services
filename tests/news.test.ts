import { describe, expect, it } from "vitest";
import { bodyBlocks, readNewsForm, slugify } from "@/lib/news";

const form = (fields: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries({ title: "Title", summary: "Summary", body: "Body", category: "news", ...fields })) data.set(key, value);
    return data;
};

describe("news posts", () => {
    it("makes a web address from a title", () => {
        expect(slugify("LAWMA's 35 new bins: what's next?")).toBe("lawmas-35-new-bins-whats-next");
        expect(slugify("!!!")).toBe("post");
    });

    it("splits a post into headings, lists and paragraphs", () => {
        expect(bodyBlocks("First line.\r\n\r\n## Heading\n\n- one\n- two\n\n<script>x</script>")).toEqual([
            { type: "paragraph", text: "First line." },
            { type: "heading", text: "Heading" },
            { type: "list", items: ["one", "two"] },
            { type: "paragraph", text: "<script>x</script>" },
        ]);
    });

    it("reads the form, dating it today unless told otherwise", () => {
        expect(readNewsForm(form({ published: "on" }), "2026-03-04")).toMatchObject({ post: { published: true, published_at: "2026-03-04T12:00:00+01:00", source_url: null } });
        expect(readNewsForm(form({ date: "2026-01-02" }), "2026-03-04")).toMatchObject({ post: { published: false, published_at: "2026-01-02T12:00:00+01:00" } });
    });

    it("refuses missing text, unknown categories and links that aren't web links", () => {
        for (const bad of [{ title: " " }, { category: "other" }, { sourceUrl: "javascript:alert(1)" }, { date: "tomorrow" }] as Record<string, string>[]) {
            expect(readNewsForm(form(bad), "2026-03-04"), JSON.stringify(bad)).toHaveProperty("error");
        }
    });
});
