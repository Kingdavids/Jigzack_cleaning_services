import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { answerQuestion } from "@/lib/ai/assistant";
import { briefingText, loadBriefing, writeSummary, type BriefingFacts } from "@/lib/ai/briefing";
import { aiConfigured, aiErrorMessage } from "@/lib/ai/claude";
import { BUSINESS } from "@/lib/config/business";
import { sendTelegram, telegramAdmins, telegramCall, telegramConfigured } from "@/lib/telegram/bot";

// The admins' assistant on Telegram: it passes on the dashboard's alerts,
// sends the briefing and answers questions. It runs inside the app's own
// server and asks Telegram for new messages, so no public address is needed.

export type TelegramMessage = { chat: { id: number; type: string }; text?: string };

const HELP = `I am the ${BUSINESS.shortName} assistant.

I will message you when something needs your attention, and you can ask me things such as:
- Who owes us the most?
- What pickups are there today?
- How much did we collect this month?

Send /briefing for the day's summary. I can read the records but not change them.`;

// The last few exchanges in each chat, so a follow-up question makes sense.
const history = new Map<string, string[]>();

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

// The listed chats whose account is still an approved admin.
async function linkedAdmins(supabase: SupabaseClient) {
    const listed = [...telegramAdmins()];
    if (!listed.length) return [];

    const { data, error } = await supabase
        .from("profiles")
        .select("id, email")
        .eq("role", "admin")
        .eq("status", "approved")
        .in("email", listed.map(([, email]) => email));

    if (error) throw new Error(`Admin lookup: ${error.message}`);

    const ids = new Map((data ?? []).map((p) => [String(p.email).toLowerCase(), p.id as string]));

    return listed.flatMap(([chatId, email]) => (ids.has(email) ? [{ chatId, id: ids.get(email)! }] : []));
}

async function briefing(supabase: SupabaseClient) {
    const facts = await loadBriefing(supabase);
    const summary = aiConfigured()
        ? await writeSummary(facts).catch((error) => {
              console.error("Briefing summary failed:", reason(error));
              return null;
          })
        : null;

    return briefingText(facts, summary);
}

export async function sendBriefingToTelegram(supabase: SupabaseClient, facts: BriefingFacts, summary: string | null) {
    const admins = await linkedAdmins(supabase);

    for (const { chatId } of admins) await sendTelegram(chatId, briefingText(facts, summary));

    return admins.length > 0;
}

export async function handleMessage(supabase: SupabaseClient, message: TelegramMessage) {
    if (message.chat.type !== "private") return;

    const chatId = String(message.chat.id);
    const admin = (await linkedAdmins(supabase)).find((a) => a.chatId === chatId);

    // A stranger learns only their own chat number, which an admin needs to add them.
    if (!admin) {
        await sendTelegram(chatId, `This is a private bot. Your chat ID is ${chatId}.`);
        return;
    }

    const text = message.text?.trim().slice(0, 1000);

    if (!text) return sendTelegram(chatId, "I can only read typed messages for now.");
    if (text === "/start" || text === "/help") return sendTelegram(chatId, HELP);

    await telegramCall("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => undefined);

    try {
        if (text.startsWith("/briefing")) return await sendTelegram(chatId, await briefing(supabase));
        if (!aiConfigured()) return await sendTelegram(chatId, "The AI is not switched on yet, so I can only send /briefing.");

        const past = history.get(chatId) ?? [];
        const answer = await answerQuestion(supabase, text, past);

        history.set(chatId, [...past, `Admin: ${text}`, `You: ${answer.slice(0, 600)}`].slice(-6));
        await sendTelegram(chatId, answer);
    } catch (error) {
        console.error("Telegram question failed:", reason(error));
        await sendTelegram(chatId, aiErrorMessage(error));
    }
}

export type Alert = { id: string; title: string; body: string | null };

// Several alerts arriving together become one message.
export function alertText(alerts: Alert[]) {
    const shown = alerts.slice(0, 15).map((a) => (a.body ? `${a.title}\n${a.body}` : a.title));
    const more = alerts.length - shown.length;

    return [...shown, more > 0 ? `...and ${more} more in the dashboard.` : null].filter(Boolean).join("\n\n");
}

// The dashboard's bell is the record of what happened, so whatever rings it
// for an admin is passed on to their phone.
async function forwardAlerts(supabase: SupabaseClient, sent: Map<string, number>, startedAt: number) {
    const lookBack = 10 * 60_000;
    const from = new Date(Math.max(startedAt, Date.now() - lookBack)).toISOString();

    for (const admin of await linkedAdmins(supabase)) {
        const { data, error } = await supabase
            .from("notifications")
            .select("id, title, body")
            .eq("recipient_id", admin.id)
            .gte("created_at", from)
            .order("created_at")
            .limit(200);

        if (error) throw new Error(`Alerts: ${error.message}`);

        const fresh = ((data ?? []) as Alert[]).filter((a) => !sent.has(a.id));
        if (!fresh.length) continue;

        await sendTelegram(admin.chatId, alertText(fresh));
        for (const alert of fresh) sent.set(alert.id, Date.now());
    }

    for (const [id, at] of sent) if (Date.now() - at > lookBack * 2) sent.delete(id);
}

async function listen(supabase: SupabaseClient) {
    let offset = 0;

    for (;;) {
        try {
            const updates = await telegramCall<{ update_id: number; message?: TelegramMessage }[]>(
                "getUpdates",
                { offset, timeout: 50, allowed_updates: ["message"] },
                60_000
            );

            for (const update of updates) {
                offset = update.update_id + 1;
                if (update.message) await handleMessage(supabase, update.message).catch((e) => console.error("Telegram message failed:", reason(e)));
            }
        } catch (error) {
            console.error("Telegram listening failed:", reason(error));
            await wait(15_000);
        }
    }
}

async function watch(supabase: SupabaseClient) {
    const sent = new Map<string, number>();
    const startedAt = Date.now();

    for (;;) {
        await wait(30_000);
        await forwardAlerts(supabase, sent, startedAt).catch((e) => console.error("Telegram alerts failed:", reason(e)));
    }
}

export function startTelegramAssistant() {
    if (!telegramConfigured()) return;

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
        console.warn("Telegram assistant is off: SUPABASE_SERVICE_ROLE_KEY is not set.");
        return;
    }

    // Once per server, even if the development server loads this again.
    const state = globalThis as { telegramAssistant?: boolean };
    if (state.telegramAssistant) return;
    state.telegramAssistant = true;

    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

    void listen(supabase);
    void watch(supabase);
    console.log(`Telegram assistant started for ${telegramAdmins().size} admin chats.`);
}
