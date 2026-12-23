'use client';

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { saveNewsPost, uploadNewsImage, type NewsActionState } from "@/app/admin/actions/news";
import { formatDate } from "@/lib/customer/billing";
import { NEWS_CATEGORIES, type NewsPost } from "@/lib/news";

const field = "w-full rounded-xl border border-white/10 bg-white/8 px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-amber-300/50";
const smallButton = "inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white/80 transition hover:bg-white/10 disabled:opacity-50";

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
    const bodyField = useRef<HTMLTextAreaElement>(null);
    const [cover, setCover] = useState(post?.cover_image ?? "");
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (!state) return;

        if (!state.success) {
            toast.error(state.error ?? "Something went wrong.");
            return;
        }

        toast.success(state.told ? `Post saved. ${state.told} people were told in their bell.` : "Post saved");
        if (post) router.push("/admin/news");
        else form.current?.reset();
    }, [state, post, router]);

    // Sends a chosen picture to the website's storage and hands back its address.
    const upload = async (file: File | undefined) => {
        if (!file) return null;

        setUploading(true);
        const data = new FormData();
        data.set("file", file);
        const result = await uploadNewsImage(data);
        setUploading(false);

        if (!result.success) {
            toast.error(result.error);
            return null;
        }

        return result.url;
    };

    const addToText = async (file: File | undefined) => {
        const url = await upload(file);
        const box = bodyField.current;
        if (!url || !box) return;

        const placeholder = "Describe the picture";
        const start = box.selectionStart ?? box.value.length;
        const before = box.value.slice(0, start);
        const after = box.value.slice(box.selectionEnd ?? start);
        const line = `![${placeholder}](${url})`;
        const lead = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";

        box.value = `${before}${lead}${line}\n\n${after}`;
        box.focus();
        const from = before.length + lead.length + 2;
        box.setSelectionRange(from, from + placeholder.length);
        toast.success("Picture added. Replace the words in the brackets with what it shows.");
    };

    return (
        <form ref={form} action={formAction} onReset={() => setCover(post?.cover_image ?? "")} className="space-y-3">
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

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <p className="text-xs text-white/55">Cover picture (shown on the News page and at the top of the post)</p>
                <input type="hidden" name="coverImage" value={cover} />
                {cover ? (
                    <div className="mt-2 flex items-start gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={cover} alt="" className="h-24 w-40 rounded-lg border border-white/10 object-cover" />
                        <div className="min-w-0 flex-1 space-y-2">
                            <input name="coverAlt" maxLength={160} defaultValue={post?.cover_alt ?? ""} placeholder="What the picture shows, in a few words" className={`${field} h-10`} />
                            <button type="button" onClick={() => setCover("")} className={smallButton}>
                                <X size={14} aria-hidden="true" /> Remove the picture
                            </button>
                        </div>
                    </div>
                ) : (
                    <label className={`${smallButton} mt-2 cursor-pointer`}>
                        <ImagePlus size={14} aria-hidden="true" />
                        {uploading ? "Uploading..." : "Choose a picture (JPG, PNG or WebP, up to 8 MB)"}
                        <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={uploading}
                            className="sr-only"
                            onChange={async (event) => {
                                const url = await upload(event.target.files?.[0]);
                                event.target.value = "";
                                if (url) setCover(url);
                            }}
                        />
                    </label>
                )}
            </div>

            <div className="block text-xs text-white/55">
                <label htmlFor="news-body">The post. Leave a blank line between paragraphs, start a heading with ## and list items with a dash.</label>
                <textarea ref={bodyField} id="news-body" name="body" required defaultValue={post?.body} className={`${field} mt-1 min-h-60 py-2 leading-relaxed`} />
                <label className={`${smallButton} mt-2 cursor-pointer`}>
                    <ImagePlus size={14} aria-hidden="true" />
                    {uploading ? "Uploading..." : "Put a picture in the text"}
                    <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploading}
                        className="sr-only"
                        onChange={async (event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            await addToText(file);
                        }}
                    />
                </label>
            </div>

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
            {post?.notified_at ? (
                <p className="text-xs text-white/50">Everyone was told about this post on {formatDate(post.notified_at)}. They are not told again.</p>
            ) : (
                <label className="flex items-start gap-2 text-sm text-white/80">
                    <input type="checkbox" name="notify" defaultChecked className="mt-0.5 h-4 w-4 accent-amber-400" />
                    <span>
                        Ring everyone&apos;s bell about it, once
                        <span className="block text-xs text-white/50">Customers, drivers and admins get an alert that opens the post. Only when it is shown on the News page.</span>
                    </span>
                </label>
            )}
            <SaveButton />
            {post && (
                <Link href={`/admin/news/preview/${post.id}`} className="block text-center text-sm font-semibold text-amber-300 hover:text-amber-200">
                    Preview the saved post
                </Link>
            )}
        </form>
    );
}
