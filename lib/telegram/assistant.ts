import type { SupabaseClient } from "@supabase/supabase-js";
import { answerQuestion } from "@/lib/ai/assistant";
import { briefingText, loadBriefing, writeSummary, type BriefingFacts } from "@/lib/ai/briefing";
import { aiConfigured, aiErrorMessage } from "@/lib/ai/claude";
import { BUSINESS } from "@/lib/config/business";
import { sendTelegram, sendTelegramDocument, telegramCall, telegramConfigured } from "@/lib/telegram/bot";
import { buildReportFor, inflowMessage, isAboutMoney, wantsDocument } from "@/lib/finance/report";
import { ngn } from "@/lib/finance/inflowPdf";
import { DASHBOARD_LINK, linksForAlerts, linksForQuestion } from "@/lib/telegram/deeplinks";
import { claimLinkCode, linkedAdmins, serviceClient, unlink } from "@/lib/telegram/links";

// The admins' assistant on Telegram: it passes on the dashboard's alerts,
// sends the briefing and answers questions. It runs inside the app's own
// server and asks Telegram for new messages, so no public address is needed.

export type TelegramMessage = { chat: { id: number; type: string; username?: string; first_name?: string }; text?: string };

const HELP = `I am the ${BUSINESS.shortName} assistant.

I will message you when something needs your attention, and you can ask me things such as:
- Who owes us the most?
- What pickups are there today?
- Who paid this week?
- How much did we collect this month, and how is it made up?
- How much should come in this month from the invoices?
- PDF of payments this week (or "income report for last month")

Send /briefing for the day's summary, or /stop to disconnect. I can read the records but not change them.`;

// The last few exchanges in each chat, so a follow-up question makes sense.
const history = new Map<string, string[]>();

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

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

    for (const { chatId } of admins) await sendTelegram(chatId, briefingText(facts, summary), [DASHBOARD_LINK]);

    return admins.length > 0;
}

export async function handleMessage(supabase: SupabaseClient, message: TelegramMessage) {
    if (message.chat.type !== "private") return;

    const chatId = String(message.chat.id);
    const text = message.text?.trim().slice(0, 1000);

    // Tapping "Connect Telegram" in the dashboard arrives as /start and a code.
    const code = text?.match(/^\/start\s+(\S+)$/)?.[1];

    if (code) {
        const name = message.chat.username ? `@${message.chat.username}` : message.chat.first_name ?? null;
        const connected = await claimLinkCode(supabase, code, chatId, name);

        return sendTelegram(chatId, connected ? `Connected.\n\n${HELP}` : "That link has expired. Tap Connect Telegram in your dashboard again.");
    }

    // A stranger learns nothing about the business.
    if (!(await linkedAdmins(supabase)).some((a) => a.chatId === chatId)) {
        return sendTelegram(chatId, "This is a private bot. To use it, tap Connect Telegram in your admin dashboard.");
    }

    if (text === "/stop") {
        await unlink(supabase, "chat_id", chatId);
        history.delete(chatId);
        return sendTelegram(chatId, "Disconnected. I will not message you again.");
    }

    if (!text) return sendTelegram(chatId, "I can only read typed messages for now.");
    if (text === "/start" || text === "/help") return sendTelegram(chatId, HELP);

    await telegramCall("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => undefined);

    try {
        // A file is asked for in words ("send the payments this week as a PDF"). It is
        // built from the records in code, so it needs no AI and never guesses.
        if (wantsDocument(text)) {
            if (!isAboutMoney(text)) {
                return await sendTelegram(chatId, "I can make a PDF of the money received, for example: \"PDF of payments this week\" or \"income report for last month\".");
            }

            const { report, pdf, filename } = await buildReportFor(supabase, text);
            const caption = `${report.period.label}: ${ngn(report.summary.total)} received from ${report.summary.count} ${report.summary.count === 1 ? "payment" : "payments"}.`;

            return await sendTelegramDocument(chatId, filename, pdf, caption, [{ label: "Open payments", path: "/admin/payments" }]);
        }

        if (text.startsWith("/briefing")) return await sendTelegram(chatId, await briefing(supabase), [DASHBOARD_LINK]);
        if (!aiConfigured()) {
            // Money questions are arithmetic, so they are answered without the AI.
            if (isAboutMoney(text)) {
                const { report } = await buildReportFor(supabase, text);
                return await sendTelegram(chatId, inflowMessage(report), [{ label: "Open payments", path: "/admin/payments" }]);
            }

            return await sendTelegram(chatId, "The AI is not switched on yet, so I can send /briefing, or answer questions about payments and income.");
        }

        const past = history.get(chatId) ?? [];
        const answer = await answerQuestion(supabase, text, past);

        history.set(chatId, [...past, `Admin: ${text}`, `You: ${answer.slice(0, 600)}`].slice(-6));
        await sendTelegram(chatId, answer, linksForQuestion(text));
    } catch (error) {
        console.error("Telegram question failed:", reason(error));
        await sendTelegram(chatId, aiErrorMessage(error));
    }
}

export type Alert = { id: string; title: string; body: string | null; href?: string | null };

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
    for (const admin of await linkedAdmins(supabase)) {
        const from = new Date(Math.max(startedAt, Date.now() - lookBack, admin.linkedAt)).toISOString();
        const { data, error } = await supabase
            .from("notifications")
            .select("id, title, body, href")
            .eq("recipient_id", admin.id)
            .gte("created_at", from)
            .order("created_at")
            .limit(200);

        if (error) throw new Error(`Alerts: ${error.message}`);

        const fresh = ((data ?? []) as Alert[]).filter((a) => !sent.has(a.id));
        if (!fresh.length) continue;

        await sendTelegram(admin.chatId, alertText(fresh), linksForAlerts(fresh));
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

    const supabase = serviceClient();

    if (!supabase) {
        console.warn("Telegram assistant is off: SUPABASE_SERVICE_ROLE_KEY is not set.");
        return;
    }

    // Once per server, even if the development server loads this again.
    const state = globalThis as { telegramAssistant?: boolean };
    if (state.telegramAssistant) return;
    state.telegramAssistant = true;

    void listen(supabase);
    void watch(supabase);
    console.log("Telegram assistant started.");
}
