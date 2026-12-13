"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { logActivity } from "@/lib/activity";
import { TIMEZONE } from "@/lib/config/business";
import { readNewsForm, slugify } from "@/lib/news";
import { requireAdmin } from "./shared";

export type NewsActionState = { success: boolean; error?: string } | null;

const FAILED = "Could not save. If this is the first post, run supabase/news-2026-12.sql first.";

function refresh() {
    revalidatePath("/news");
    revalidatePath("/news/[slug]", "page");
    revalidatePath("/admin/news");
}

export async function saveNewsPost(_prevState: NewsActionState, formData: FormData): Promise<NewsActionState> {
    const profile = await requireAdmin();
    const supabase = await createClient();

    const parsed = readNewsForm(formData, new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE }));
    if ("error" in parsed) return { success: false, error: parsed.error };

    const id = String(formData.get("id") ?? "");
    const { post } = parsed;

    if (id) {
        // The web address stays as it was, so links already shared keep working.
        const { data, error } = await supabase
            .from("news_posts")
            .update({ ...post, updated_at: new Date().toISOString() })
            .eq("id", id)
            .select("id");

        if (error || !data?.length) {
            console.error("saveNewsPost update error:", error?.message);
            return { success: false, error: FAILED };
        }
    } else {
        const slug = slugify(post.title);
        const insert = (address: string) => supabase.from("news_posts").insert({ ...post, slug: address, created_by: profile.id });

        let { error } = await insert(slug);
        // 23505: another post already has that address.
        if (error?.code === "23505") ({ error } = await insert(`${slug}-${randomUUID().slice(0, 4)}`));

        if (error) {
            console.error("saveNewsPost insert error:", error.message);
            return { success: false, error: FAILED };
        }
    }

    await logActivity(supabase, profile, "news_saved", `${id ? "Edited" : "Added"} the news post "${post.title}"`);
    refresh();

    return { success: true };
}

export async function setNewsPublished(id: string, published: boolean): Promise<NewsActionState> {
    const profile = await requireAdmin();
    const supabase = await createClient();

    const { data, error } = await supabase.from("news_posts").update({ published, updated_at: new Date().toISOString() }).eq("id", id).select("title");
    if (error || !data?.length) return { success: false, error: "Could not change that post." };

    await logActivity(supabase, profile, "news_saved", `${published ? "Published" : "Took down"} the news post "${data[0].title}"`);
    refresh();

    return { success: true };
}

export async function deleteNewsPost(id: string): Promise<NewsActionState> {
    const profile = await requireAdmin();
    const supabase = await createClient();

    const { data, error } = await supabase.from("news_posts").delete().eq("id", id).select("title");
    if (error || !data?.length) return { success: false, error: "Could not delete that post." };

    await logActivity(supabase, profile, "news_deleted", `Deleted the news post "${data[0].title}"`);
    refresh();

    return { success: true };
}
