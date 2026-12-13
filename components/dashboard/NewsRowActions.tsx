'use client';

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { deleteNewsPost, setNewsPublished, type NewsActionState } from "@/app/admin/actions/news";
import ConfirmDialog from "@/components/dashboard/ConfirmDialog";

const button = "rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold text-white/80 transition hover:bg-white/10 disabled:opacity-50";

export default function NewsRowActions({ id, title, published }: { id: string; title: string; published: boolean }) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [asking, setAsking] = useState(false);

    const run = async (action: () => Promise<NewsActionState>, done: string) => {
        setBusy(true);
        const result = await action();
        setBusy(false);
        setAsking(false);

        if (!result?.success) {
            toast.error(result?.error ?? "Something went wrong.");
            return;
        }

        toast.success(done);
        router.refresh();
    };

    return (
        <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => run(() => setNewsPublished(id, !published), published ? "Taken down" : "Published")} className={button}>
                {published ? "Take down" : "Publish"}
            </button>
            <Link href={`/admin/news?edit=${id}#post-form`} className={button}>
                Edit
            </Link>
            <button type="button" disabled={busy} onClick={() => setAsking(true)} className={`${button} text-red-300`}>
                Delete
            </button>
            <ConfirmDialog
                open={asking}
                title="Delete this post?"
                confirmLabel="Yes, delete it"
                tone="danger"
                busy={busy}
                onConfirm={() => run(() => deleteNewsPost(id), "Deleted")}
                onCancel={() => setAsking(false)}
            >
                <p>&quot;{title}&quot; will be removed for good.</p>
            </ConfirmDialog>
        </div>
    );
}
