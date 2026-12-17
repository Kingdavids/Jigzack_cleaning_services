import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { runInvoiceGeneration, runScheduleGeneration } from "@/lib/billing/run";
import { runBillingEmails } from "@/lib/billing/notify";
import { billingMonthLabel, invoiceDayFor } from "@/lib/billing/pricing";
import { escapeHtml, sendEmail } from "@/lib/send-email";
import { aiConfigured } from "@/lib/ai/claude";
import { briefingHtml, loadBriefing, writeSummary } from "@/lib/ai/briefing";
import { siteOrigin } from "@/lib/site-origin";
import { sendBriefingToTelegram } from "@/lib/telegram/assistant";
import { telegramConfigured } from "@/lib/telegram/bot";
import { TIMEZONE } from "@/lib/config/business";
import { BUSINESS } from "@/lib/config/business";

// Called once a day by the GitHub Actions workflow in .github/workflows.
// Pickups are topped up every day (existing dates are skipped). Monthly
// invoices are created on the 25th (the 20th in December), Lagos time, for that same
// month, and never twice for a month.
// There is no signed-in user here, so it runs with the service key, and the
// shared secret is the only thing that lets a request in.

export const dynamic = "force-dynamic";

function sameSecret(given: string, expected: string) {
    // Hash first so the comparison is fixed length and timing safe.
    const a = createHash("sha256").update(given).digest();
    const b = createHash("sha256").update(expected).digest();
    return timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
    const secret = process.env.CRON_SECRET;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

    if (!secret || !serviceKey || !url) {
        return NextResponse.json({ error: "Scheduled billing is not configured." }, { status: 503 });
    }

    const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");

    if (!given || !sameSecret(given, secret)) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const lagosDay = new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE });
    const isInvoiceDay = Number(lagosDay.slice(8, 10)) === invoiceDayFor(Number(lagosDay.slice(5, 7)));
    const forceInvoices = request.nextUrl.searchParams.get("invoices") === "force";

    const schedules = await runScheduleGeneration(supabase);
    const invoices = isInvoiceDay || forceInvoices ? await runInvoiceGeneration(supabase) : null;

    // Invoice and reminder emails to customers go out after the invoices exist.
    const emails = await runBillingEmails(supabase);

    // Erase customers who have been in Recently deleted for 30 days, along with
    // their photo files. Before the recently-deleted SQL has run this does nothing.
    let purged = 0;
    const { data: purge } = await supabase.rpc("purge_deleted_customers", { p_days: 30 });

    if (purge && typeof purge === "object") {
        const result = purge as { purged?: number; photo_urls?: string[] };
        purged = Number(result.purged ?? 0);

        const paths = (result.photo_urls ?? [])
            .map((u) => u.split("/task-photos/")[1])
            .filter(Boolean)
            .map((p) => decodeURIComponent(p));

        if (paths.length > 0) await supabase.storage.from("task-photos").remove(paths);
    }

    const changed =
        schedules.created > 0 ||
        (invoices?.created ?? 0) > 0 ||
        (invoices?.error ?? 0) > 0 ||
        (invoices?.unregistered.created ?? 0) > 0 ||
        (invoices?.unregistered.error ?? 0) > 0 ||
        emails.newInvoices > 0 ||
        emails.reminders > 0 ||
        emails.failed > 0 ||
        purged > 0 ||
        Boolean(emails.skipped);

    if (changed) {
        const { data: admins } = await supabase
            .from("profiles")
            .select("email")
            .eq("role", "admin")
            .eq("status", "approved");

        const to = (admins ?? []).map((a) => a.email as string).filter(Boolean);

        const lines = [
            `<p>The daily billing job ran on ${escapeHtml(lagosDay)}.</p>`,
            `<p>Pickups added: <strong>${schedules.created}</strong> across ${schedules.customers} customers.</p>`,
        ];

        if (invoices) {
            lines.push(
                `<p>Invoices for ${escapeHtml(billingMonthLabel())}: <strong>${invoices.created}</strong> created, ${invoices.exists} already existed` +
                    (invoices["no-pricing"] > 0 ? `, ${invoices["no-pricing"]} skipped because no priced property types are recorded` : "") +
                    (invoices.prepaid > 0 ? `, ${invoices.prepaid} skipped because they paid in advance` : "") +
                    (invoices.error > 0 ? `, <strong>${invoices.error} failed</strong>` : "") +
                    ".</p>"
            );

            if (invoices.unregistered.people > 0) {
                const people = invoices.unregistered;
                lines.push(
                    `<p>Customers not registered on the app: <strong>${people.created}</strong> invoices created, ${people.exists} already existed` +
                        (people.prepaid > 0 ? `, ${people.prepaid} skipped because they paid in advance` : "") +
                        (people.paused > 0 ? `, ${people.paused} paused` : "") +
                        (people.registered > 0 ? `, ${people.registered} skipped because they now have a login` : "") +
                        (people.error > 0 ? `, <strong>${people.error} failed</strong>` : "") +
                        ". These are not emailed; share them from Payments.</p>"
                );
            }
        }

        lines.push(
            `<p>Customer emails: <strong>${emails.newInvoices}</strong> new invoice notices, <strong>${emails.reminders}</strong> payment reminders` +
                (emails.failed > 0 ? `, <strong>${emails.failed} could not be sent</strong>` : "") +
                ".</p>"
        );

        if (purged > 0) lines.push(`<p>Erased <strong>${purged}</strong> customer${purged === 1 ? "" : "s"} that had been in Recently deleted for 30 days.</p>`);

        if (emails.skipped) lines.push(`<p><strong>Customer emails were skipped.</strong> ${escapeHtml(emails.skipped)}</p>`);

        lines.push("<p>Review and edit them in the admin dashboard under Tasks and Payments.</p>");

        await sendEmail({ to, subject: `${BUSINESS.shortName} billing job summary`, html: lines.join("") });
    }

    // The morning briefing to the admins, by email once the AI is switched on
    // and on Telegram once that is. It must never stop the rest of the job.
    let briefed = false;

    if (aiConfigured() || telegramConfigured()) {
        try {
            briefed = await sendBriefing(supabase);
        } catch (err) {
            console.error("Daily briefing failed:", err);
        }
    }

    // Pickups whose date has passed are marked serviced. Quietly does nothing before the crew SQL has run.
    await supabase.rpc("mark_past_tasks_serviced");

    // Old notifications are not kept forever. Quietly does nothing before the table exists.
    await supabase
        .from("notifications")
        .delete()
        .lt("created_at", new Date(Date.now() - 60 * 86_400_000).toISOString());

    return NextResponse.json({ ok: true, day: lagosDay, schedules, invoices, emails, purged, briefed });
}

async function sendBriefing(supabase: SupabaseClient) {
    const facts = await loadBriefing(supabase);

    // Without the AI's sentences the figures still go out.
    const summary = aiConfigured()
        ? await writeSummary(facts).catch((err) => {
              console.error("Briefing summary failed:", err);
              return null;
          })
        : null;

    const telegram = telegramConfigured()
        ? await sendBriefingToTelegram(supabase, facts, summary).catch((err) => {
              console.error("Telegram briefing failed:", err instanceof Error ? err.message : err);
              return false;
          })
        : false;

    if (!aiConfigured()) return telegram;

    const { data: admins } = await supabase.from("profiles").select("email").eq("role", "admin").eq("status", "approved");
    const to = (admins ?? []).map((a) => a.email as string).filter(Boolean);

    return sendEmail({
        to,
        subject: `${BUSINESS.shortName} daily briefing, ${facts.day}`,
        html: briefingHtml(facts, summary, `${await siteOrigin()}/admin`),
    });
}
