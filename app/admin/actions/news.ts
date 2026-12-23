"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { logActivity } from "@/lib/activity";
import { TIMEZONE } from "@/lib/config/business";
import { isMissingColumn, readNewsForm, slugify } from "@/lib/news";
import { requireAdmin } from "./shared";

export type NewsActionState = { success: boolean; error?: string; told?: number } | null;

const FAILED = "Could not save. If this is the first post, run supabase/news-2026-12.sql first.";
const NOT_SWITCHED_ON = "Telling everyone isn't switched on yet. Run supabase/news-images-2026-12.sql in Supabase first.";

function refresh() {
    revalidatePath("/news");
    revalidatePath("/news/[slug]", "page");
    revalidatePath("/admin/news");
}

// Rings the bell of every approved account, once per post. The database does
// the work and refuses a second go, so editing or re-publishing never repeats it.
async function tellEveryone(supabase: SupabaseClient, id: string): Promise<{ told: number } | { error: string }> {
    const { data, error } = await supabase.rpc("announce_news_post", { p_post: id });

    if (error) {
        console.error("announce_news_post error:", error.message);
        return { error: /announce_news_post/.test(error.message) && /not (find|exist)|schema cache/i.test(error.message) ? NOT_SWITCHED_ON : "The post was saved, but everyone could not be told. Please try again." };
    }

    return { told: Number(data) || 0 };
}

export async function saveNewsPost(_prevState: NewsActionState, formData: FormData): Promise<NewsActionState> {
    const profile = await requireAdmin();
    const supabase = await createClient();

    const parsed = readNewsForm(formData, new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE }));
    if ("error" in parsed) return { success: false, error: parsed.error };

    const id = String(formData.get("id") ?? "");
    const { post, notify } = parsed;
    // Before the picture columns exist a post is saved without them.
    const { cover_image: _image, cover_alt: _alt, ...withoutCover } = post;
    void _image;
    void _alt;

    let savedId = id;

    if (id) {
        // The web address stays as it was, so links already shared keep working.
        const update = (values: object) => supabase.from("news_posts").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id).select("id");

        let { data, error } = await update(post);
        if (isMissingColumn(error) && !post.cover_image) ({ data, error } = await update(withoutCover));

        if (error || !data?.length) {
            console.error("saveNewsPost update error:", error?.message);
            return { success: false, error: isMissingColumn(error) ? "Pictures aren't switched on yet. Run supabase/news-images-2026-12.sql in Supabase first." : FAILED };
        }
    } else {
        const slug = slugify(post.title);
        const insert = (values: object, address: string) =>
            supabase.from("news_posts").insert({ ...values, slug: address, created_by: profile.id }).select("id").single();

        let { data, error } = await insert(post, slug);
        // 23505: another post already has that address.
        if (error?.code === "23505") ({ data, error } = await insert(post, `${slug}-${randomUUID().slice(0, 4)}`));
        if (isMissingColumn(error) && !post.cover_image) {
            ({ data, error } = await insert(withoutCover, slug));
            if (error?.code === "23505") ({ data, error } = await insert(withoutCover, `${slug}-${randomUUID().slice(0, 4)}`));
        }

        if (error || !data) {
            console.error("saveNewsPost insert error:", error?.message);
            return { success: false, error: isMissingColumn(error) ? "Pictures aren't switched on yet. Run supabase/news-images-2026-12.sql in Supabase first." : FAILED };
        }

        savedId = data.id as string;
    }

    await logActivity(supabase, profile, "news_saved", `${id ? "Edited" : "Added"} the news post "${post.title}"`);

    let told: number | undefined;
    if (post.published && notify && savedId) {
        const result = await tellEveryone(supabase, savedId);
        refresh();
        if ("error" in result) return { success: false, error: result.error };
        told = result.told;
        if (told > 0) await logActivity(supabase, profile, "news_saved", `Told ${told} people about the news post "${post.title}"`);
    } else {
        refresh();
    }

    return { success: true, told };
}

export async function setNewsPublished(id: string, published: boolean, notify = false): Promise<NewsActionState> {
    const profile = await requireAdmin();
    const supabase = await createClient();

    const { data, error } = await supabase.from("news_posts").update({ published, updated_at: new Date().toISOString() }).eq("id", id).select("title");
    if (error || !data?.length) return { success: false, error: "Could not change that post." };

    await logActivity(supabase, profile, "news_saved", `${published ? "Published" : "Took down"} the news post "${data[0].title}"`);

    let told: number | undefined;
    if (published && notify) {
        const result = await tellEveryone(supabase, id);
        refresh();
        if ("error" in result) return { success: false, error: result.error };
        told = result.told;
        if (told > 0) await logActivity(supabase, profile, "news_saved", `Told ${told} people about the news post "${data[0].title}"`);
    } else {
        refresh();
    }

    return { success: true, told };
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

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

// Puts a picture where the website can show it, and returns its address.
export async function uploadNewsImage(formData: FormData): Promise<{ success: true; url: string } | { success: false; error: string }> {
    const profile = await requireAdmin();
    const file = formData.get("file");

    if (!(file instanceof File) || file.size === 0) return { success: false, error: "Choose a picture first." };

    const extension = IMAGE_TYPES[file.type];
    if (!extension) return { success: false, error: "Use a JPG, PNG or WebP picture." };
    if (file.size > MAX_IMAGE_BYTES) return { success: false, error: "That picture is over 8 MB. Choose a smaller one." };

    const supabase = await createClient();
    const path = `${profile.id}/${Date.now()}-${randomUUID().slice(0, 8)}.${extension}`;
    const { error } = await supabase.storage.from("news-images").upload(path, file, { contentType: file.type, upsert: false });

    if (error) {
        console.error("uploadNewsImage error:", error.message);
        return { success: false, error: /bucket/i.test(error.message) && /not found/i.test(error.message) ? "Pictures aren't switched on yet. Run supabase/news-images-2026-12.sql in Supabase first." : "Could not upload the picture. Please try again." };
    }

    return { success: true, url: supabase.storage.from("news-images").getPublicUrl(path).data.publicUrl };
}
