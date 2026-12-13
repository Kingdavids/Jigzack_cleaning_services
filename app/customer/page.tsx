import Link from "next/link";
import { cookies } from "next/headers";
import { Truck } from "lucide-react";
import { requireDashboardAccess } from "@/lib/dashboard/requireDashboardAccess";
import { formatDate, naira, resolveBilling } from "@/lib/customer/billing";
import { loadWithPaid } from "@/lib/billing/balance";
import { amountDue } from "@/lib/customer/amountDue";
import { billingMonthLabel, INVOICE_DAY } from "@/lib/billing/pricing";
import { taskDisplayStatus } from "@/lib/tasks";
import { loadPrepayments, prepaidUntil } from "@/lib/billing/prepaid";
import { discountInfo, loadEstateUnits, type DiscountableCustomer } from "@/lib/billing/generate";
import { describeFacilities } from "@/lib/customer/facilities";
import { customerFrequency, describeFrequency, todayKey } from "@/lib/billing/schedule";
import DashboardShell from "@/components/dashboard/DashboardShell";
import CustomerHomeTop from "@/components/dashboard/CustomerHomeTop";
import SectionCard from "@/components/dashboard/SectionCard";
import PropertySwitcher from "@/components/dashboard/PropertySwitcher";
import LiveRefresh from "@/components/dashboard/LiveRefresh";
import { ACTIVE_PROPERTY_COOKIE, loadCombinedOutstanding, loadMyProperties, resolveActiveProperty } from "@/lib/dashboard/propertyLinks";

type TaskRow = {
    id: string;
    title: string | null;
    status: string | null;
    scheduled_date: string | null;
    zone: string | null;
    employee_id?: string | null;
    completed_at: string | null;
    en_route_at?: string | null;
};

function DetailList({ items }: { items: { label: string; value: React.ReactNode }[] }) {
    return (
        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
                <div key={item.label}>
                    <dt className="text-xs uppercase tracking-[0.12em] text-white/40">{item.label}</dt>
                    <dd className="mt-0.5 break-words text-white/90">
                        {item.value || <span className="text-white/30">Not provided</span>}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export default async function CustomerPage({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
    const { property: queryProperty } = await searchParams;
    // Falls back to the last property picked from the switcher, so leaving
    // this page for another one and coming back keeps showing the same one.
    const requestedProperty = queryProperty ?? (await cookies()).get(ACTIVE_PROPERTY_COOKIE)?.value;
    const { profile, supabase, unreadCount, customer: ownCustomer } = await requireDashboardAccess("customer");

    // Empty for everyone except a customer an admin invited to manage more
    // than one property; switching just changes which one this page shows.
    const myProperties = await loadMyProperties(supabase, profile.id, { full_name: ownCustomer?.full_name ?? null, address: ownCustomer?.address ?? null });
    const { activeProfileId, isLinked } = await resolveActiveProperty(supabase, profile.id, requestedProperty);

    const customer = isLinked ? (await supabase.from("customers").select("*").eq("profile_id", activeProfileId).maybeSingle()).data : ownCustomer;

    const { billingProfileId, billingCustomer, isTenant } = await resolveBilling(supabase, activeProfileId, customer);

    // Only queried once there is actually more than one property, since it is
    // otherwise the exact same figure this page already shows below.
    const combinedOutstanding =
        myProperties.length > 1 ? await loadCombinedOutstanding(supabase, myProperties.map((p) => p.profileId)) : null;

    const [tasks, invoices] = await Promise.all([
        isTenant
            ? Promise.resolve([] as TaskRow[])
            : supabase
                .from("tasks")
                .select("*")
                .eq("customer_id", activeProfileId)
                .order("scheduled_date", { ascending: true })
                .limit(200)
                .then((r) => (r.data ?? []) as TaskRow[]),
        loadWithPaid(
            (select) => supabase.from("payments").select(select).eq("customer_id", billingProfileId).limit(200),
            "id, amount, arrears, status, invoice_month, created_at"
        ) as Promise<
            {
                id: string;
                amount: number | string | null;
                arrears: number | string | null;
                status: string | null;
                invoice_month: string | null;
                created_at: string;
                amount_paid?: number | string | null;
            }[]
        >,
    ]);

    const today = todayKey();

    const completed = tasks
        .filter((t) => (t.status ?? "").toLowerCase() === "completed")
        .sort((a, b) => (b.completed_at ?? b.scheduled_date ?? "").localeCompare(a.completed_at ?? a.scheduled_date ?? ""));

    const upcoming = tasks
        .filter((t) => !["completed", "declined"].includes((t.status ?? "pending").toLowerCase()))
        .sort((a, b) => (a.scheduled_date ?? "9999").localeCompare(b.scheduled_date ?? "9999"));

    // A pickup today that the crew has set off for.
    const onTheWayNow = upcoming.some((t) => t.scheduled_date === today && (t.status ?? "pending") === "pending" && t.en_route_at);
    const nextPickups = upcoming.filter((t) => t.scheduled_date && t.scheduled_date >= today).slice(0, 3);
    const lastService = completed[0] ?? null;

    // What there is to pay, across every invoice with something left on it.
    const due = amountDue(invoices, billingMonthLabel());

    // Whether they have already told us about a transfer for one of those. Asked
    // on its own, so the page still loads if that column is not there.
    const unpaidIds = due.unpaid.map((i) => i.id);
    const { data: reportedRows } =
        !isTenant && unpaidIds.length > 0
            ? await supabase.from("payments").select("id, transfer_reported_at").in("id", unpaidIds).not("transfer_reported_at", "is", null).limit(1)
            : { data: null };
    const reported = reportedRows?.[0] ?? null;
    // A new report goes against the oldest month still waiting.
    const payTarget = isTenant ? null : (due.unpaid.find((i) => i.id === reported?.id) ?? due.unpaid.find((i) => i.status === "pending") ?? null);

    // When the next monthly invoice is due to appear.
    const lagosDate = today.split("-").map(Number);
    const nextInvoiceOn = new Date(Date.UTC(lagosDate[0], lagosDate[1] - (lagosDate[2] < INVOICE_DAY ? 1 : 0), INVOICE_DAY));
    const nextInvoiceText = `Your ${nextInvoiceOn.toLocaleString("en-US", { month: "long", timeZone: "UTC" })} invoice will be ready on ${nextInvoiceOn.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}.`;

    const paidUpTo = isTenant ? null : prepaidUntil(await loadPrepayments(supabase, activeProfileId));

    // An estate's own units, so a discount reads against their real per-unit
    // priced total rather than the older count-based one.
    const estateUnits = billingCustomer?.is_estate ? await loadEstateUnits(supabase, billingProfileId) : undefined;
    const discount = discountInfo(billingCustomer as unknown as DiscountableCustomer, estateUnits);

    const { counted, notes } = describeFacilities(customer?.facility_details);
    const vacancies = describeFacilities(customer?.vacancies).counted;
    const frequency = customerFrequency(customer);

    return (
        <DashboardShell
            role="customer"
            profileId={profile.id}
            title={`Welcome, ${profile.full_name ?? customer?.full_name ?? "there"}`}
            subtitle="Here's what's happening with your account."
            unreadCount={unreadCount}
        >
            {/* Pickups and invoices change on the admin side; this keeps the figures here in step. */}
            <LiveRefresh tables={["tasks", "payments"]} />
            <div className="space-y-6">
                {/* Shown only while a crew member has said they are heading to this customer. */}
                {onTheWayNow && (
                    <div className="flex items-center gap-3 rounded-2xl border border-amber-300/40 bg-amber-300/10 px-5 py-4">
                        <Truck className="h-6 w-6 shrink-0 text-amber-300" />
                        <div>
                            <p className="font-bold text-amber-200">Your crew is on the way</p>
                            <p className="text-sm text-white/70">Please make sure your waste is out and ready for pickup.</p>
                        </div>
                    </div>
                )}

                {combinedOutstanding !== null && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm">
                        <span className="text-white/60">
                            Across all {myProperties.length} of your properties:{" "}
                            <span className="font-bold text-amber-300">{naira(combinedOutstanding)}</span> owed
                        </span>
                        <PropertySwitcher properties={myProperties} activeProfileId={activeProfileId} />
                    </div>
                )}

                {myProperties.filter((p) => p.needsDetails).map((p) => (
                    <div key={p.profileId} className="rounded-xl border border-amber-300/25 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
                        <p className="font-semibold">You&apos;ve been invited to add another property</p>
                        <p className="mt-1 text-amber-100/80">
                            Fill in its address and details, and it bills separately from your other property.
                        </p>
                        <Link href={`/customer/properties/${p.profileId}`} className="mt-2 inline-block font-semibold underline underline-offset-2">
                            Add the property
                        </Link>
                    </div>
                ))}

                {!isTenant && String(customer?.property_type ?? "").toLowerCase() === "commercial" && invoices.length === 0 && (
                    <div className="rounded-xl border border-amber-300/25 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
                        <p className="font-semibold">Your site will be inspected before we quote</p>
                        <p className="mt-1 text-amber-100/80">
                            We survey every commercial facility first, because the right price depends on your waste. Our team will contact you to
                            arrange the visit. Use Messages if you would like to suggest a time.
                        </p>
                    </div>
                )}

                <CustomerHomeTop
                    due={due}
                    isTenant={isTenant}
                    payTarget={payTarget}
                    reportedAt={(reported?.transfer_reported_at as string | null | undefined) ?? null}
                    nextInvoiceText={nextInvoiceText}
                    pickups={nextPickups.map((task) => ({ ...task, badge: taskDisplayStatus(task.status, Boolean(task.employee_id), Boolean(task.en_route_at)) }))}
                    lastServiced={
                        lastService
                            ? formatDate(lastService.completed_at ?? lastService.scheduled_date)
                            : customer?.last_serviced
                                ? formatDate(customer.last_serviced)
                                : null
                    }
                    servicesDone={completed.length}
                    plan={customer?.preferred_pickup_frequency ?? null}
                    planHelp={describeFrequency(frequency)}
                />

                {isTenant && (
                    <div className="rounded-xl border border-sky-400/20 bg-sky-400/[0.06] px-4 py-3 text-sm text-sky-200">
                        You&apos;re set up as a tenant. Use Messages to raise a complaint, and Payments to view or
                        download your estate&apos;s shared utility bill.
                    </div>
                )}

                {paidUpTo && (
                    <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] px-4 py-3 text-sm text-emerald-100">
                        <p className="font-semibold">Paid in advance until {paidUpTo}</p>
                        <p className="mt-0.5 text-emerald-100/75">No invoices are made for the months you have paid for. Your receipt is under Payments.</p>
                    </div>
                )}

                {discount && (
                    <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] px-4 py-3 text-sm text-emerald-100">
                        <p className="font-semibold">You&apos;re on a {discount.percent}% discount</p>
                        <p className="mt-0.5 text-emerald-100/75">
                            {discount.reason ? discount.reason : "Applied automatically to your monthly charge."} See it on your invoice under
                            Payments.
                        </p>
                    </div>
                )}

                <SectionCard
                    id="details"
                    collapsible
                    title={isTenant ? "Your account details" : "Your property and account details"}
                    description={
                        isTenant
                            ? "The details on your account."
                            : "What we have on file for your account and property. Contact us if anything needs correcting."
                    }
                >
                    <div className="space-y-6">
                        <div>
                            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">Account holder</p>
                            <DetailList
                                items={[
                                    { label: "Name", value: customer?.full_name ?? profile.full_name },
                                    { label: "Email", value: customer?.email ?? profile.email },
                                    { label: "Phone", value: customer?.phone },
                                    { label: "WhatsApp", value: customer?.whatsapp_number },
                                ]}
                            />
                        </div>

                        {!isTenant && customer && (
                            <>
                                <div className="border-t border-white/10 pt-5">
                                    <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">Property</p>
                                    <DetailList
                                        items={[
                                            { label: "Address", value: customer.address },
                                            { label: "L.G.A", value: customer.lga },
                                            { label: "State", value: customer.state },
                                            { label: "Landmark", value: customer.landmark },
                                            { label: "Property type", value: <span className="capitalize">{customer.property_type}</span> },
                                            { label: "Property class", value: customer.property_class },
                                            { label: "Account code", value: customer.account_code },
                                            { label: "Property code", value: customer.property_code },
                                        ]}
                                    />

                                    {(counted.length > 0 || notes.length > 0) && (
                                        <div className="mt-4">
                                            <p className="text-xs uppercase tracking-[0.12em] text-white/40">Units on the property</p>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                {counted.map((f) => (
                                                    <span key={f.label} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm">
                                                        {f.label}: <strong>{f.count}</strong>
                                                    </span>
                                                ))}
                                            </div>
                                            {notes.map((n) => (
                                                <p key={n.label} className="mt-2 text-sm text-white/60">
                                                    <span className="text-white/40">{n.label}:</span> {n.text}
                                                </p>
                                            ))}
                                        </div>
                                    )}

                                    {vacancies.length > 0 && (
                                        <div className="mt-4 rounded-xl border border-amber-300/20 bg-amber-400/[0.06] px-4 py-3 text-sm text-amber-100">
                                            Vacant units on record (not billed):{" "}
                                            {vacancies.map((v) => `${v.label} ${v.count}`).join(", ")}
                                            {customer.vacancy_note ? `. ${customer.vacancy_note}` : ""}
                                        </div>
                                    )}
                                </div>

                                <div className="border-t border-white/10 pt-5">
                                    <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">Service</p>
                                    <DetailList
                                        items={[
                                            { label: "Pickup frequency", value: customer.preferred_pickup_frequency },
                                            { label: "Waste type", value: customer.waste_type },
                                            { label: "Special notes", value: customer.special_notes },
                                        ]}
                                    />
                                </div>
                            </>
                        )}

                        {isTenant && billingCustomer && (
                            <div className="border-t border-white/10 pt-5">
                                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">Your estate</p>
                                <DetailList
                                    items={[
                                        { label: "Estate", value: billingCustomer.full_name },
                                        { label: "Address", value: billingCustomer.address },
                                    ]}
                                />
                            </div>
                        )}
                    </div>
                </SectionCard>
            </div>
        </DashboardShell>
    );
}
