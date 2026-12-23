'use client';

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { deleteNewsPost, setNewsPublished, type NewsActionState } from "@/app/admin/actions/news";
import ConfirmDialog from "@/components/dashboard/ConfirmDialog";

const button = "rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold text-white/80 transition hover:bg-white/10 disabled:opacity-50";

// publishOnly leaves out Preview, Edit and Delete, for the preview page.
export default function NewsRowActions({ id, title, published, told, publishOnly = false }: { id: string; title: string; published: boolean; told: boolean; publishOnly?: boolean }) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [asking, setAsking] = useState(false);

    const run = async (action: () => Promise<NewsActionState>, done: (result: NonNullable<NewsActionState>) => string) => {
        setBusy(true);
        const result = await action();
        setBusy(false);
        setAsking(false);

        if (!result?.success) {
            toast.error(result?.error ?? "Something went wrong.");
            return;
        }

        toast.success(done(result));
        router.refresh();
    };

    return (
        <div className="flex flex-wrap gap-2">
            {published ? (
                <>
                    <button type="button" disabled={busy} onClick={() => run(() => setNewsPublished(id, false), () => "Taken down")} className={button}>
                        Take down
                    </button>
                    {!told && (
                        <button type="button" disabled={busy} onClick={() => run(() => setNewsPublished(id, true, true), (r) => `${r.told ?? 0} people were told in their bell`)} className={button}>
                            Tell everyone
                        </button>
                    )}
                </>
            ) : (
                <>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(() => setNewsPublished(id, true, !told), (r) => (r.told ? `Published. ${r.told} people were told in their bell` : "Published"))}
                        className={`${button} border-amber-300/40 text-amber-200`}
                    >
                        {told ? "Publish" : "Publish and tell everyone"}
                    </button>
                    {!told && (
                        <button type="button" disabled={busy} onClick={() => run(() => setNewsPublished(id, true), () => "Published quietly")} className={button}>
                            Publish quietly
                        </button>
                    )}
                </>
            )}
            {!publishOnly && (
                <>
                    <Link href={`/admin/news/preview/${id}`} className={button}>
                        Preview
                    </Link>
                    <Link href={`/admin/news?edit=${id}#post-form`} className={button}>
                        Edit
                    </Link>
                    <button type="button" disabled={busy} onClick={() => setAsking(true)} className={`${button} text-red-300`}>
                        Delete
                    </button>
                </>
            )}
            <ConfirmDialog
                open={asking}
                title="Delete this post?"
                confirmLabel="Yes, delete it"
                tone="danger"
                busy={busy}
                onConfirm={() => run(() => deleteNewsPost(id), () => "Deleted")}
                onCancel={() => setAsking(false)}
            >
                <p>&quot;{title}&quot; will be removed for good.</p>
            </ConfirmDialog>
        </div>
    );
}
