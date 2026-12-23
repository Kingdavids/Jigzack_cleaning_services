import type { SupabaseClient } from "@supabase/supabase-js";
import { amountPaid, balanceOf, invoiceTotal, loadInstallmentsChunked, loadWithPaid, round2, type Installment, type Payable } from "@/lib/billing/balance";
import { billToOf } from "@/lib/billing/billTo";
import { TIMEZONE } from "@/lib/config/business";

// Money received, worked out the way the admin dashboard's "Collected" card
// does it, so the two always agree:
//   part payments recorded in the period
// + advance payments received in the period
// + invoices settled in one go (before part payments existed) in the period.
// An invoice settled from an advance payment is not new money, so it is left out.
// Every figure here is added up in code. The AI is only ever shown the results.

export type ReceiptKind = "part payment" | "advance payment" | "paid in full";

export type Receipt = {
    // When it was received, as a Lagos date.
    day: string;
    at: string;
    payer: string;
    amount: number;
    kind: ReceiptKind;
    // The invoice month it went to, where there is one.
    invoiceMonth: string | null;
    method: string | null;
    reference: string | null;
};

const lagosDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TIMEZONE });

type InvoiceInfo = { id: string; invoice_month: string | null; bill_to?: unknown; customer?: { full_name: string | null } | null };

const payerOf = (invoice: InvoiceInfo | undefined) => invoice?.customer?.full_name ?? billToOf(invoice)?.full_name ?? "Unknown customer";

export type ReceiptSources = {
    installments: Pick<Installment, "payment_id" | "amount" | "method" | "reference" | "paid_at">[];
    invoices: InvoiceInfo[];
    advances: { amount: number | string; method: string | null; reference: string | null; paid_at: string; covered_months: string[] | null; customer: { full_name: string | null } | null }[];
    // Invoices marked paid in the period, with every installment they have ever had.
    paidInvoices: (Payable & InvoiceInfo & { paid_at: string | null; payment_method: string | null; payment_reference?: string | null })[];
    installmentsOfPaid: { payment_id: string }[];
};

// Puts the three kinds of receipt side by side, newest last.
export function assembleReceipts(sources: ReceiptSources): Receipt[] {
    const byId = new Map(sources.invoices.map((invoice) => [invoice.id, invoice]));
    const receipts: Receipt[] = [];

    for (const item of sources.installments) {
        const invoice = byId.get(item.payment_id);
        receipts.push({
            day: lagosDay(item.paid_at),
            at: item.paid_at,
            payer: payerOf(invoice),
            amount: Number(item.amount ?? 0),
            kind: "part payment",
            invoiceMonth: invoice?.invoice_month ?? null,
            method: item.method ?? null,
            reference: item.reference ?? null,
        });
    }

    for (const advance of sources.advances) {
        receipts.push({
            day: lagosDay(advance.paid_at),
            at: advance.paid_at,
            payer: advance.customer?.full_name ?? "Unknown customer",
            amount: Number(advance.amount ?? 0),
            kind: "advance payment",
            invoiceMonth: advance.covered_months?.length ? advance.covered_months.join(", ") : null,
            method: advance.method ?? null,
            reference: advance.reference ?? null,
        });
    }

    const withInstallments = new Set(sources.installmentsOfPaid.map((item) => item.payment_id));

    for (const invoice of sources.paidInvoices) {
        if (invoice.payment_method === "Advance payment" || withInstallments.has(invoice.id) || !invoice.paid_at) continue;

        receipts.push({
            day: lagosDay(invoice.paid_at),
            at: invoice.paid_at,
            payer: payerOf(invoice),
            amount: invoiceTotal(invoice),
            kind: "paid in full",
            invoiceMonth: invoice.invoice_month ?? null,
            method: invoice.payment_method ?? null,
            reference: invoice.payment_reference ?? null,
        });
    }

    return receipts.sort((a, b) => a.at.localeCompare(b.at));
}

export type ReceiptSummary = {
    total: number;
    count: number;
    byKind: { kind: ReceiptKind; total: number; count: number }[];
    byDay: { day: string; total: number; count: number }[];
};

const KINDS: ReceiptKind[] = ["part payment", "advance payment", "paid in full"];

export function summarizeReceipts(receipts: Receipt[]): ReceiptSummary {
    const days = new Map<string, { total: number; count: number }>();

    for (const receipt of receipts) {
        const day = days.get(receipt.day) ?? { total: 0, count: 0 };
        days.set(receipt.day, { total: round2(day.total + receipt.amount), count: day.count + 1 });
    }

    return {
        total: round2(receipts.reduce((sum, r) => sum + r.amount, 0)),
        count: receipts.length,
        byKind: KINDS.map((kind) => {
            const of = receipts.filter((r) => r.kind === kind);
            return { kind, total: round2(of.reduce((sum, r) => sum + r.amount, 0)), count: of.length };
        }).filter((row) => row.count > 0),
        byDay: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, value]) => ({ day, ...value })),
    };
}

// The database hands out at most 1000 rows a request, and a total that quietly
// leaves some out would be wrong, so read every page. Rows are ordered by id so
// the pages do not overlap.
type Page = PromiseLike<{ data: unknown[] | null; error: { code?: string; message: string } | null }>;

async function readAll(page: (from: number, to: number) => Page) {
    const rows: unknown[] = [];

    for (let from = 0; ; from += 1000) {
        const { data, error } = await page(from, from + 999);
        if (error) return { data: null, error };

        rows.push(...(data ?? []));
        if ((data?.length ?? 0) < 1000) return { data: rows, error: null };
    }
}

// Receipts from one moment up to, not including, another.
export async function loadReceipts(supabase: SupabaseClient, from: string, to: string): Promise<Receipt[]> {
    const [installmentRes, advanceRes, paidRes] = await Promise.all([
        readAll((a, b) =>
            supabase.from("payment_installments").select("id, payment_id, amount, method, reference, paid_at").gte("paid_at", from).lt("paid_at", to).order("id").range(a, b)
        ),
        readAll((a, b) =>
            supabase
                .from("prepayments")
                .select("id, amount, method, reference, paid_at, covered_months, customer:profiles!prepayments_customer_id_fkey(full_name)")
                .gte("paid_at", from)
                .lt("paid_at", to)
                .order("id")
                .range(a, b)
        ),
        readAll((a, b) =>
            supabase
                .from("payments")
                .select("id, amount, arrears, status, invoice_month, bill_to, paid_at, payment_method, payment_reference, customer:profiles!payments_customer_id_fkey(full_name)")
                .eq("status", "paid")
                .gte("paid_at", from)
                .lt("paid_at", to)
                .order("id")
                .range(a, b)
        ),
    ]);

    // A missing table (the part payments or advance payments SQL not run) just
    // means none. Any other error is a real problem, not "no money".
    const missingTable = (error: { code?: string } | null) => error?.code === "42P01" || error?.code === "PGRST205";
    if (installmentRes.error && !missingTable(installmentRes.error)) throw new Error(`Part payments: ${installmentRes.error.message}`);
    if (advanceRes.error && !missingTable(advanceRes.error)) throw new Error(`Advance payments: ${advanceRes.error.message}`);

    const installments = installmentRes.error ? [] : ((installmentRes.data ?? []) as ReceiptSources["installments"]);
    const advances = advanceRes.error ? [] : ((advanceRes.data ?? []) as unknown as ReceiptSources["advances"]);
    if (paidRes.error) throw new Error(`Paid invoices: ${paidRes.error.message}`);
    const paidInvoices = (paidRes.data ?? []) as unknown as ReceiptSources["paidInvoices"];

    // Names for the invoices the part payments went to.
    const wanted = [...new Set(installments.map((item) => item.payment_id))];
    const invoices: InvoiceInfo[] = [...paidInvoices];
    const missing = wanted.filter((id) => !invoices.some((invoice) => invoice.id === id));

    for (let i = 0; i < missing.length; i += 80) {
        const { data, error } = await supabase
            .from("payments")
            .select("id, invoice_month, bill_to, customer:profiles!payments_customer_id_fkey(full_name)")
            .in("id", missing.slice(i, i + 80));
        if (error) throw new Error(`Invoices for payments: ${error.message}`);
        invoices.push(...((data ?? []) as unknown as InvoiceInfo[]));
    }

    const installmentsOfPaid = await loadInstallmentsChunked(
        supabase,
        paidInvoices.map((invoice) => invoice.id)
    );

    return assembleReceipts({ installments, invoices, advances, paidInvoices, installmentsOfPaid });
}

export type MonthBilling = {
    month: string;
    invoices: number;
    serviceCharges: number;
    arrearsCarried: number;
    totalDue: number;
    receivedAgainstThem: number;
    stillToCome: number;
    fullyPaid: number;
};

// What the invoices generated for a month add up to, and how much of it has
// come in. "Arrears carried" is an earlier unpaid balance written onto the new
// invoice, so it is shown apart from the month's own charge.
export function summarizeBilling(month: string, rows: Payable[]): MonthBilling {
    const live = rows.filter((row) => row.status !== "failed");

    return {
        month,
        invoices: live.length,
        serviceCharges: round2(live.reduce((sum, row) => sum + Number(row.amount ?? 0), 0)),
        arrearsCarried: round2(live.reduce((sum, row) => sum + Number(row.arrears ?? 0), 0)),
        totalDue: round2(live.reduce((sum, row) => sum + invoiceTotal(row), 0)),
        receivedAgainstThem: round2(live.reduce((sum, row) => sum + amountPaid(row), 0)),
        stillToCome: round2(live.reduce((sum, row) => sum + balanceOf(row), 0)),
        fullyPaid: live.filter((row) => balanceOf(row) === 0).length,
    };
}

export async function loadMonthBilling(supabase: SupabaseClient, month: string): Promise<MonthBilling> {
    const rows: Payable[] = [];

    // The database hands out at most 1000 rows at a time.
    for (let from = 0; ; from += 1000) {
        const page = (await loadWithPaid(
            (select) => supabase.from("payments").select(select).eq("invoice_month", month).order("id").range(from, from + 999),
            "id, amount, arrears, status"
        )) as Payable[];

        rows.push(...page);
        if (page.length < 1000) break;
    }

    return summarizeBilling(month, rows);
}
