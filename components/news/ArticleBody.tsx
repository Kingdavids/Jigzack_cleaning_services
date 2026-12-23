import { bodyBlocks } from "@/lib/news";

// A post's text as headings, lists, paragraphs and pictures. The first
// paragraph is set a little larger, like the opening of a news story.
export default function ArticleBody({ body }: { body: string }) {
    const blocks = bodyBlocks(body);
    const firstParagraph = blocks.findIndex((block) => block.type === "paragraph");

    return (
        <div className="space-y-5 text-[17px] leading-8 text-white/80">
            {blocks.map((block, index) => {
                if (block.type === "heading") {
                    return (
                        <h2 key={index} className="pt-6 text-2xl font-extrabold tracking-tight text-white">
                            {block.text}
                        </h2>
                    );
                }

                if (block.type === "list") {
                    return (
                        <ul key={index} className="list-disc space-y-2 pl-6 marker:text-amber-300">
                            {block.items.map((item, i) => (
                                <li key={i}>{item}</li>
                            ))}
                        </ul>
                    );
                }

                if (block.type === "image") {
                    return (
                        <figure key={index} className="!my-8">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={block.src} alt={block.alt} loading="lazy" decoding="async" className="max-h-[32rem] w-full rounded-2xl border border-white/10 object-cover" />
                            {block.alt && <figcaption className="mt-2 text-center text-sm text-white/50">{block.alt}</figcaption>}
                        </figure>
                    );
                }

                return (
                    <p key={index} className={`whitespace-pre-line ${index === firstParagraph ? "text-xl leading-9 text-white/90" : ""}`}>
                        {block.text}
                    </p>
                );
            })}
        </div>
    );
}
