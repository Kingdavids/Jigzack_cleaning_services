import TelegramCard from "@/components/dashboard/TelegramCard";
import { telegramConfigured } from "@/lib/telegram/bot";
import { linkStatus, serviceClient } from "@/lib/telegram/links";

// Shown to an admin once the platform has a Telegram bot. The status is read
// for the signed in admin only, whose id the page passes in.
export default async function TelegramSection({ profileId }: { profileId: string }) {
    const supabase = telegramConfigured() ? serviceClient() : null;

    return supabase ? <TelegramCard initial={await linkStatus(supabase, profileId)} /> : null;
}
