'use client';

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { saveNewsPost, type NewsActionState } from "@/app/admin/actions/news";
import { NEWS_CATEGORIES, type NewsPost } from "@/lib/news";

const field = "w-full rounded-xl border border-white/10 bg-white/8 px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-amber-300/50";

function SaveButton() {
    const { pending } = useFormStatus();

    return (
        <button type="submit" disabled={pending} className="w-full rounded-xl bg-amber-400 px-4 py-2.5 font-bold text-black transition hover:bg-amber-300 disabled:opacity-60">
            {pending ? "Saving..." : "Save post"}
        </button>
    );
}

export default function NewsForm({ post }: { post?: NewsPost }) {
    const router = useRouter();
    const [state, formAction] = useActionState<NewsActionState, FormData>(saveNewsPost, null);
    const form = useRef<HTMLFormElement>(null);

    useEffect(() => {
        if (!state) return;

        if (!state.success) {
            toast.error(state.error ?? "Something went wrong.");
            return;
        }

        toast.success("Post saved");
        if (post) router.push("/admin/news");
        else form.current?.reset();
    }, [state, post, router]);

    return (
        <form ref={form} action={formAction} className="space-y-3">
            {post && <input type="hidden" name="id" value={post.id} />}
            <label className="block text-xs text-white/55">
                Title
                <input name="title" required maxLength={160} defaultValue={post?.title} className={`${field} mt-1 h-11`} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-white/55">
                    Type
                    <select name="category" defaultValue={post?.category ?? "news"} className={`${field} mt-1 h-11 bg-[#141518]`}>
                        {Object.entries(NEWS_CATEGORIES).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="block text-xs text-white/55">
                    Date shown (today if empty)
                    <input type="date" name="date" defaultValue={post?.published_at.slice(0, 10)} className={`${field} mt-1 h-11`} />
                </label>
            </div>
            <label className="block text-xs text-white/55">
                Short summary
                <textarea name="summary" required maxLength={400} defaultValue={post?.summary} className={`${field} mt-1 min-h-20 py-2`} />
            </label>
            <label className="block text-xs text-white/55">
                The post. Leave a blank line between paragraphs, start a heading with ## and list items with a dash.
                <textarea name="body" required defaultValue={post?.body} className={`${field} mt-1 min-h-60 py-2 leading-relaxed`} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-white/55">
                    Where it came from (optional)
                    <input name="sourceName" maxLength={120} defaultValue={post?.source_name ?? ""} placeholder="LAWMA" className={`${field} mt-1 h-11`} />
                </label>
                <label className="block text-xs text-white/55">
                    Link to the source (optional)
                    <input type="url" name="sourceUrl" defaultValue={post?.source_url ?? ""} placeholder="https://" className={`${field} mt-1 h-11`} />
                </label>
            </div>
            <label className="flex items-center gap-2 text-sm text-white/80">
                <input type="checkbox" name="published" defaultChecked={post?.published ?? false} className="h-4 w-4 accent-amber-400" />
                Show it on the public News page
            </label>
            <SaveButton />
        </form>
    );
}
