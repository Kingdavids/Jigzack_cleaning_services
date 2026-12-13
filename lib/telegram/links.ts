import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Who the Telegram bot talks to. An admin taps "Connect Telegram", which opens
// the bot with a one-time code, and the bot records their chat against their
// account. The table is closed to everyone but the server.

export const CODE_MINUTES = 15;

export function serviceClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

// Before supabase/telegram-2026-12.sql has been run there is no table.
const missingTable = (error: { code?: string }) => error.code === "PGRST205" || error.code === "42P01";

async function approvedAdmins(supabase: SupabaseClient, ids: string[]) {
    if (!ids.length) return new Set<string>();

    const { data, error } = await supabase.from("profiles").select("id").eq("role", "admin").eq("status", "approved").in("id", ids);
    if (error) throw new Error(`Admin lookup: ${error.message}`);

    return new Set((data ?? []).map((p) => p.id as string));
}

// The connected chats whose account is still an approved admin, so removing an
// admin in the app also cuts their phone off.
export async function linkedAdmins(supabase: SupabaseClient) {
    const { data, error } = await supabase.from("telegram_links").select("profile_id, chat_id, linked_at").not("chat_id", "is", null);

    if (error) {
        if (missingTable(error)) return [];
        throw new Error(`Telegram links: ${error.message}`);
    }

    const links = (data ?? []) as { profile_id: string; chat_id: number; linked_at: string }[];
    const approved = await approvedAdmins(supabase, links.map((l) => l.profile_id));

    return links
        .filter((l) => approved.has(l.profile_id))
        .map((l) => ({ id: l.profile_id, chatId: String(l.chat_id), linkedAt: Date.parse(l.linked_at) }));
}

export async function linkStatus(supabase: SupabaseClient, profileId: string) {
    const { data, error } = await supabase.from("telegram_links").select("chat_id, chat_name").eq("profile_id", profileId).maybeSingle();

    if (error && !missingTable(error)) console.error("Telegram status failed:", error.message);

    return { ready: !error, connected: Boolean(data?.chat_id), name: (data?.chat_name as string | null) ?? null };
}

// A new code for this admin. Any phone already connected stays connected until
// the code is used.
export async function createLinkCode(supabase: SupabaseClient, profileId: string) {
    const code = randomBytes(24).toString("base64url");
    const { error } = await supabase
        .from("telegram_links")
        .upsert({ profile_id: profileId, link_code: code, code_expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString() }, { onConflict: "profile_id" });

    if (error) throw new Error(`Telegram code: ${error.message}`);

    return code;
}

// Connects a chat to the admin whose link was tapped. A code works once.
export async function claimLinkCode(supabase: SupabaseClient, code: string, chatId: string, chatName: string | null) {
    if (!/^[\w-]{20,64}$/.test(code)) return false;

    const { data: waiting } = await supabase
        .from("telegram_links")
        .select("profile_id")
        .eq("link_code", code)
        .gt("code_expires_at", new Date().toISOString())
        .maybeSingle();

    if (!waiting || !(await approvedAdmins(supabase, [waiting.profile_id as string])).size) return false;

    // A phone belongs to one account at a time.
    await supabase.from("telegram_links").update({ chat_id: null, chat_name: null, linked_at: null }).eq("chat_id", chatId);

    const { data, error } = await supabase
        .from("telegram_links")
        .update({ chat_id: chatId, chat_name: chatName, linked_at: new Date().toISOString(), link_code: null, code_expires_at: null })
        .eq("link_code", code)
        .select("profile_id");

    if (error) throw new Error(`Telegram connect: ${error.message}`);

    return data?.length === 1;
}

export async function unlink(supabase: SupabaseClient, column: "profile_id" | "chat_id", value: string) {
    const { error } = await supabase.from("telegram_links").delete().eq(column, value);

    if (error) throw new Error(`Telegram disconnect: ${error.message}`);
}
