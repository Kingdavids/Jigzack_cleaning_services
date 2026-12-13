// Talking to Telegram. The assistant stays off until TELEGRAM_BOT_TOKEN is set.

const token = () => process.env.TELEGRAM_BOT_TOKEN ?? "";

export const telegramConfigured = () => Boolean(token());

// Who the bot talks to: "chat_id:admin_email", separated by commas. Only
// private chats, so a group added by mistake never sees the business.
export function telegramAdmins(value = process.env.TELEGRAM_ADMINS ?? "") {
    const admins = new Map<string, string>();

    for (const entry of value.split(",")) {
        const [chat, email] = entry.split(":").map((part) => part.trim());

        if (/^\d+$/.test(chat) && email?.includes("@")) admins.set(chat, email.toLowerCase());
    }

    return admins;
}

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

// Plain text only, so nothing a customer typed is read as formatting.
export async function sendTelegram(chatId: string, text: string) {
    for (const piece of splitMessage(text)) {
        await telegramCall("sendMessage", { chat_id: chatId, text: piece, disable_web_page_preview: true });
    }
}
