"use server";

import { createClient } from "@/utils/supabase/server";
import { getUserProfile } from "@/lib/auth/getUserProfile";
import { isFullAdmin } from "@/lib/auth/roles";
import { aiConfigured, aiErrorMessage } from "@/lib/ai/claude";
import { checkReceipt, readReceipt, receiptMediaType, type ReceiptFlag, type ReceiptReading } from "@/lib/ai/receipt";
import { briefingLines, loadBriefing, writeSummary, type BriefingFacts } from "@/lib/ai/briefing";
import { balanceOf } from "@/lib/billing/balance";
import { BUSINESS, REGISTRATION_FEE_NGN, TIMEZONE } from "@/lib/config/business";
import { PAYMENT_RECEIPT_BUCKET } from "@/lib/bank-details";

export type ReceiptCheckResult =
    | { success: true; reading: ReceiptReading; flags: ReceiptFlag[] }
    | { success: false; error: string };

async function fullAdmin() {
    const profile = await getUserProfile();

    return isFullAdmin(profile) && profile.status === "approved";
}

// Reads a stored receipt and compares it with what is owed. The file is found
// from the database row, never from a path the browser sends. Nothing is saved
// and nothing is marked paid.
async function check(path: string | null | undefined, amount: number, invoicedOn: string | null): Promise<ReceiptCheckResult> {
    if (!aiConfigured()) return { success: false, error: "The AI is not switched on." };
    if (!path) return { success: false, error: "No receipt is attached." };

    const mediaType = receiptMediaType(path);
    if (!mediaType) return { success: false, error: "The AI can't open this kind of file. Please look at it yourself." };

    const supabase = await createClient();
    const { data: file, error } = await supabase.storage.from(PAYMENT_RECEIPT_BUCKET).download(path);

    if (error || !file) {
        console.error("Receipt download failed:", error?.message);
        return { success: false, error: "Could not open the receipt." };
    }

    try {
        const reading = await readReceipt(Buffer.from(await file.arrayBuffer()).toString("base64"), mediaType);
        const flags = checkReceipt(reading, {
            amount,
            invoicedOn,
            today: new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE }),
            accountName: BUSINESS.bank.accountName,
            accounts: BUSINESS.bank.banks,
        });

        return { success: true, reading, flags };
    } catch (err) {
        console.error("Receipt reading failed:", err);
        return { success: false, error: aiErrorMessage(err) };
    }
}

export async function checkInvoiceReceipt(paymentId: string): Promise<ReceiptCheckResult> {
    if (!(await fullAdmin())) return { success: false, error: "Only admins can do this." };

    const supabase = await createClient();
    const { data: invoice } = await supabase.from("payments").select("*").eq("id", paymentId).maybeSingle();

    if (!invoice) return { success: false, error: "Could not find that invoice." };

    const made = invoice.created_at ? new Date(invoice.created_at as string).toLocaleDateString("en-CA", { timeZone: TIMEZONE }) : null;

    return check(invoice.transfer_receipt_path as string | null, balanceOf(invoice), made);
}

export async function checkRegistrationReceipt(profileId: string): Promise<ReceiptCheckResult> {
    if (!(await fullAdmin())) return { success: false, error: "Only admins can do this." };

    const supabase = await createClient();
    const { data: customer } = await supabase.from("customers").select("*").eq("profile_id", profileId).maybeSingle();

    if (!customer) return { success: false, error: "Could not find that customer." };

    return check(customer.registration_fee_receipt_path as string | null, REGISTRATION_FEE_NGN, null);
}

export type BriefingResult =
    | { success: true; summary: string | null; lines: string[]; behind: BriefingFacts["furthestBehind"]; note?: string }
    | { success: false; error: string };

export async function getBriefing(): Promise<BriefingResult> {
    const profile = await getUserProfile();

    if (profile.role !== "admin" || profile.status !== "approved") return { success: false, error: "Only admins can do this." };

    const supabase = await createClient();
    let facts: BriefingFacts;

    try {
        facts = await loadBriefing(supabase);
    } catch (err) {
        console.error("Briefing failed:", err);
        return { success: false, error: "Could not gather today's figures. Please try again." };
    }

    const base = { success: true as const, lines: briefingLines(facts), behind: facts.furthestBehind };

    // The figures are still worth showing if the AI is unavailable.
    try {
        return { ...base, summary: aiConfigured() ? await writeSummary(facts) : null };
    } catch (err) {
        console.error("Briefing summary failed:", err);
        return { ...base, summary: null, note: aiErrorMessage(err) };
    }
}
