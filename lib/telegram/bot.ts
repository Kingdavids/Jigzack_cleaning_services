import { linkButtons, type TelegramLink } from "@/lib/telegram/deeplinks";

// Talking to Telegram. The assistant stays off until TELEGRAM_BOT_TOKEN is set.

const token = () => process.env.TELEGRAM_BOT_TOKEN ?? "";

export const telegramConfigured = () => Boolean(token());

export async function telegramCall<T>(method: string, body: Record<string, unknown>, timeout = 15_000): Promise<T> {
    const response = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeout),
    });
    const answer = (await response.json()) as { ok: boolean; result: T; description?: string };

    if (!answer.ok) throw new Error(`Telegram ${method}: ${answer.description ?? response.status}`);

    return answer.result;
}

let username: string | undefined;

// The bot's @name, for the link that opens it.
export async function botUsername() {
    username ??= (await telegramCall<{ username: string }>("getMe", {})).username;

    return username;
}

// Telegram refuses messages over 4096 characters, so long ones go in pieces,
// broken between lines where possible.
export function splitMessage(text: string, limit = 4000) {
    const pieces: string[] = [];
    let rest = text;

    while (rest.length > limit) {
        const line = rest.lastIndexOf("\n", limit);
        const cut = line > 0 ? line : limit;
        pieces.push(rest.slice(0, cut));
        rest = rest.slice(cut).replace(/^\n/, "");
    }

    return rest ? [...pieces, rest] : pieces;
}

// A file under the chat, such as a PDF. Buttons go under it the same way as
// under a message, and are dropped if Telegram refuses them.
export async function sendTelegramDocument(chatId: string, filename: string, bytes: Uint8Array, caption: string, links: TelegramLink[] = []) {
    const markup = linkButtons(links);

    for (const withButtons of markup ? [true, false] : [false]) {
        const form = new FormData();
        form.set("chat_id", chatId);
        form.set("caption", caption.slice(0, 1000));
        form.set("document", new Blob([bytes as BlobPart], { type: "application/pdf" }), filename);
        if (withButtons && markup) form.set("reply_markup", JSON.stringify(markup));

        const response = await fetch(`https://api.telegram.org/bot${token()}/sendDocument`, { method: "POST", body: form, signal: AbortSignal.timeout(60_000) });
        const answer = (await response.json()) as { ok: boolean; description?: string };

        if (answer.ok) return;
        if (!withButtons || !markup) throw new Error(`Telegram sendDocument: ${answer.description ?? response.status}`);
        console.error("Telegram buttons refused, sending without:", answer.description);
    }
}

// Plain text only, so nothing a customer typed is read as formatting. Links
// become buttons under the last piece. If Telegram refuses the buttons (for
// instance for an address that is not public), the message still goes.
export async function sendTelegram(chatId: string, text: string, links: TelegramLink[] = []) {
    const pieces = splitMessage(text);
    const markup = linkButtons(links);

    for (const [index, piece] of pieces.entries()) {
        const last = index === pieces.length - 1;
        const message = { chat_id: chatId, text: piece, disable_web_page_preview: true };

        if (last && markup) {
            try {
                await telegramCall("sendMessage", { ...message, reply_markup: markup });
                continue;
            } catch (error) {
                console.error("Telegram buttons refused, sending without:", error instanceof Error ? error.message : error);
            }
        }

        await telegramCall("sendMessage", message);
    }
}
