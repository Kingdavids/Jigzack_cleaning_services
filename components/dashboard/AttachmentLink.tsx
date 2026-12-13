'use client';

import { useEffect, useState } from "react";
import { Download, Paperclip } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { MESSAGE_ATTACHMENT_BUCKET } from "@/lib/message-select";

const LIFETIME_SECONDS = 3600;

// The files are private, so each has a link that lasts an hour. The links are
// made before anyone taps: a window opened after waiting for one is silently
// blocked on iPhones, which looked like the file not opening at all.
export default function AttachmentLink({
                                           path,
                                           name,
                                           tone = "light",
                                       }: {
    path: string;
    name: string | null;
    tone?: "light" | "dark";
}) {
    const [links, setLinks] = useState<{ view: string; download: string } | null>(null);
    const [failed, setFailed] = useState(false);
    const [brokenImage, setBrokenImage] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const label = name || "Attachment";

    useEffect(() => {
        let current = true;

        const sign = async () => {
            const bucket = createClient().storage.from(MESSAGE_ATTACHMENT_BUCKET);
            const [view, download] = await Promise.all([
                bucket.createSignedUrl(path, LIFETIME_SECONDS),
                bucket.createSignedUrl(path, LIFETIME_SECONDS, { download: name || true }),
            ]);

            if (!current) return;

            if (view.data?.signedUrl && download.data?.signedUrl) {
                setLinks({ view: view.data.signedUrl, download: download.data.signedUrl });
                setFailed(false);
            } else {
                setFailed(true);
            }
        };

        sign();

        // Renewed before they run out, for a page left open or a phone coming back to it.
        const timer = window.setInterval(sign, (LIFETIME_SECONDS - 600) * 1000);
        const onReturn = () => document.visibilityState === "visible" && sign();
        document.addEventListener("visibilitychange", onReturn);

        return () => {
            current = false;
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onReturn);
        };
    }, [path, name, attempt]);

    const isImage = /\.(jpe?g|png|webp)$/i.test(path);
    const isIphonePhoto = /\.(heic|heif)$/i.test(path);
    const chip = `inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
        tone === "dark" ? "border-black/25 bg-black/10 text-black hover:bg-black/20" : "border-white/15 bg-white/5 text-amber-300 hover:bg-white/10"
    }`;

    return (
        <div className="mt-2 space-y-2 whitespace-normal" onClick={(event) => event.stopPropagation()}>
            {failed && !links ? (
                <button type="button" onClick={() => setAttempt((n) => n + 1)} className={chip}>
                    <Paperclip className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}: couldn&apos;t load. Try again</span>
                </button>
            ) : !links ? (
                <span className={`${chip} opacity-60`}>
                    <Paperclip className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                </span>
            ) : (
                <>
                    {isImage && !brokenImage && (
                        <a href={links.view} target="_blank" rel="noreferrer" className="block">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={links.view} alt={label} onError={() => setBrokenImage(true)} className="max-h-72 w-auto max-w-full rounded-lg" />
                        </a>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                        <a href={links.view} target="_blank" rel="noreferrer" className={chip}>
                            <Paperclip className="h-3.5 w-3.5 shrink-0" />
                            <span className="max-w-52 truncate">{label}</span>
                        </a>
                        <a href={links.download} className={chip}>
                            <Download className="h-3.5 w-3.5 shrink-0" />
                            Download
                        </a>
                    </div>
                    {isIphonePhoto && <p className="text-[11px] opacity-70">iPhone photo format. If it doesn&apos;t open here, download it.</p>}
                </>
            )}
        </div>
    );
}
