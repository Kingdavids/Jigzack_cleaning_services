'use client';

import { Link2, MessageCircle } from "lucide-react";
import { toast } from "sonner";

const button = "inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-semibold text-white/80 transition hover:bg-white/10";

// Share a story: WhatsApp first, since that is where most people pass things on.
export default function ShareLinks({ url, title }: { url: string; title: string }) {
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            toast.success("Link copied");
        } catch {
            toast.error("Could not copy the link.");
        }
    };

    return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm text-white/50">Share</span>
            <a href={`https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`} target="_blank" rel="noreferrer" className={button}>
                <MessageCircle size={16} aria-hidden="true" /> WhatsApp
            </a>
            <button type="button" onClick={copy} className={button}>
                <Link2 size={16} aria-hidden="true" /> Copy link
            </button>
        </div>
    );
}
