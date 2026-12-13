"use server";

import { getUserProfile } from "@/lib/auth/getUserProfile";
import { botUsername, telegramConfigured } from "@/lib/telegram/bot";
import { createLinkCode, linkStatus, serviceClient, unlink } from "@/lib/telegram/links";

// An admin connecting their own phone. Each action works only on the account of
// the person signed in, never on an id sent by the browser.
async function ownAccount() {
    const profile = await getUserProfile();
    const supabase = telegramConfigured() ? serviceClient() : null;

    return profile.role === "admin" && profile.status === "approved" && supabase ? { id: profile.id as string, supabase } : null;
}

export async function connectTelegram(): Promise<{ success: true; url: string } | { success: false; error: string }> {
    const account = await ownAccount();
    if (!account) return { success: false, error: "Telegram is not switched on for you." };

    try {
        const [username, code] = await Promise.all([botUsername(), createLinkCode(account.supabase, account.id)]);

        return { success: true, url: `https://t.me/${username}?start=${code}` };
    } catch (error) {
        console.error("connectTelegram failed:", error instanceof Error ? error.message : error);
        return { success: false, error: "Could not prepare the link. Please try again." };
    }
}

export async function getTelegramStatus() {
    const account = await ownAccount();

    return account ? linkStatus(account.supabase, account.id) : null;
}

export async function disconnectTelegram(): Promise<{ success: boolean }> {
    const account = await ownAccount();
    if (!account) return { success: false };

    try {
        await unlink(account.supabase, "profile_id", account.id);
        return { success: true };
    } catch (error) {
        console.error("disconnectTelegram failed:", error instanceof Error ? error.message : error);
        return { success: false };
    }
}
