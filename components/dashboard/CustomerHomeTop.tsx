import Link from "next/link";
import { Camera, ChevronDown, ChevronRight, CircleAlert, Truck } from "lucide-react";
import { formatDate, invoiceNumber, naira } from "@/lib/customer/billing";
import { balanceOf } from "@/lib/billing/balance";
import type { amountDue, DueInvoice } from "@/lib/customer/amountDue";
import { BUSINESS } from "@/lib/config/business";
import StatusBadge from "@/components/dashboard/StatusBadge";
import InvoiceTransferForm from "@/components/dashboard/InvoiceTransferForm";

export type HomePickup = { id: string; scheduled_date: string | null; title: string | null; zone: string | null; badge: string };

const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-5";

// The first things a customer needs: what to pay and how, then the next pickup
// and the two things they most often come to do.
export default function CustomerHomeTop({
    due,
    isTenant,
    payTarget,
    reportedAt,
    nextInvoiceText,
    pickups,
    lastServiced,
    servicesDone,
    plan,
    planHelp,
}: {
    due: ReturnType<typeof amountDue<DueInvoice>>;
    isTenant: boolean;
    // The invoice a "I paid by transfer" report is sent against; none for tenants.
    payTarget: DueInvoice | null;
    // Set when they have already told us they paid and it is not yet confirmed.
    reportedAt: string | null;
    nextInvoiceText: string;
    pickups: HomePickup[];
    lastServiced: string | null;
    servicesDone: number;
    plan: string | null;
    planHelp: string;
}) {
    const { current, unpaid, total } = due;
    const [next, ...later] = pickups;
    const monthOf = (invoice: DueInvoice) => invoice.invoice_month ?? formatDate(invoice.created_at);

    return (
        <div className={`grid items-start gap-4 ${isTenant ? "" : "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"}`}>
            <section id="bill" className={`scroll-mt-24 rounded-2xl border bg-white/[0.03] p-5 md:p-6 ${total > 0 ? "border-amber-400/40" : "border-white/10"}`}>
                <p className="text-sm text-white/55">{isTenant ? "Owed on your estate's bill" : "To pay now"}</p>

                {!current ? (
                    <p className="mt-1 text-2xl font-bold">No invoice yet</p>
                ) : total > 0 ? (
                    <>
                        <p className="mt-1 text-4xl font-bold text-amber-300">{naira(total)}</p>
                        <p className="mt-1 text-sm text-white/55">
                            {due.arrears > 0
                                ? `${monthOf(current)} ${naira(due.charges)} + ${due.onlyEarlier ? "arrears" : "other unpaid"} ${naira(due.arrears)}`
                                : `For ${monthOf(current)}`}
                        </p>
                    </>
                ) : (
                    <p className="mt-1 text-2xl font-bold text-emerald-300">Nothing, you&apos;re all paid up</p>
                )}

                {reportedAt && total > 0 && (
                    <p className="mt-3 rounded-xl border border-sky-400/20 bg-sky-400/[0.06] px-3 py-2 text-sm text-sky-200">
                        You told us you paid on {formatDate(reportedAt)}. We will confirm it soon.
                    </p>
                )}

                {payTarget && total > 0 && (
                    <details className="group mt-4">
                        <summary className="flex cursor-pointer list-none items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 font-bold text-black transition hover:bg-amber-300 [&::-webkit-details-marker]:hidden">
                            {reportedAt ? "Bank details and proof of payment" : "Pay and send receipt"}
                            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
                        </summary>
                        <div className="mt-3 space-y-3 rounded-xl border border-white/10 bg-black/20 p-4 text-sm">
                            <p className="text-white/55">Pay by bank transfer to {BUSINESS.bank.accountName}</p>
                            {BUSINESS.bank.banks.map((bank) => (
                                <p key={bank.bank} className="flex flex-wrap justify-between gap-2">
                                    <span className="text-white/70">{bank.bank}</span>
                                    <span className="select-all text-lg font-bold tracking-wide">{bank.number}</span>
                                </p>
                            ))}
                            <p className="text-xs text-white/55">
                                Use <strong>{invoiceNumber(payTarget.id)}</strong> as your payment reference, then tell us below.
                            </p>
                            <InvoiceTransferForm paymentId={payTarget.id} reported={Boolean(reportedAt)} />
                        </div>
                    </details>
                )}

                {current && (
                    <Link
                        href={`/customer/invoices/${current.id}`}
                        className="mt-3 block rounded-xl border border-white/10 bg-white/[0.03] py-2.5 text-center text-sm font-semibold transition hover:bg-white/[0.07]"
                    >
                        View invoice {invoiceNumber(current.id)}
                    </Link>
                )}

                {unpaid.length > 1 && (
                    <details className="group mt-3">
                        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-amber-300 [&::-webkit-details-marker]:hidden">
                            See the {unpaid.length} unpaid invoices
                            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
                        </summary>
                        <ul className="mt-2 divide-y divide-white/10 rounded-xl border border-white/10">
                            {unpaid.map((invoice) => (
                                <li key={invoice.id}>
                                    <Link href={`/customer/invoices/${invoice.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-white/[0.04]">
                                        <span>
                                            {monthOf(invoice)}
                                            <span className="ml-2 text-xs text-white/40">{invoiceNumber(invoice.id)}</span>
                                        </span>
                                        <span className="font-semibold text-amber-300">{naira(balanceOf(invoice))}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </details>
                )}

                <p className="mt-4 text-xs text-white/40">{nextInvoiceText}</p>
            </section>

            {!isTenant && (
                <div className="space-y-4">
                    <section id="next" className={`scroll-mt-24 ${card}`}>
                        <Link href="/customer/schedule" className="flex items-center gap-3">
                            <Truck className="h-6 w-6 shrink-0 text-amber-300" />
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm text-white/55">Next pickup</span>
                                <span className="block text-lg font-bold">{next ? formatDate(next.scheduled_date, "Date to be confirmed") : "Not scheduled"}</span>
                            </span>
                            <ChevronRight className="h-5 w-5 shrink-0 text-white/40" />
                        </Link>

                        {next && (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-white/55">
                                <span>
                                    {next.title ?? "Scheduled pickup"}
                                    {next.zone ? ` · ${next.zone}` : ""}
                                </span>
                                <StatusBadge status={next.badge} />
                            </div>
                        )}
                        {later.length > 0 && (
                            <ul className="mt-3 space-y-2 border-t border-white/10 pt-3 text-sm">
                                {later.map((task) => (
                                    <li key={task.id} className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-white/70">
                                            Then {formatDate(task.scheduled_date)}
                                            {task.zone && task.zone !== next.zone ? ` · ${task.zone}` : ""}
                                        </span>
                                        <StatusBadge status={task.badge} />
                                    </li>
                                ))}
                            </ul>
                        )}

                        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-sm">
                            <div>
                                <dt className="text-xs text-white/40">Last serviced</dt>
                                <dd className="font-semibold">{lastServiced ?? "Not yet"}</dd>
                                <dd className="text-xs text-white/40">{servicesDone} services completed</dd>
                            </div>
                            <div>
                                <dt className="text-xs text-white/40">Pickup plan</dt>
                                <dd className="font-semibold">{plan ?? "Not set"}</dd>
                                <dd className="text-xs text-white/40">{planHelp}</dd>
                            </div>
                        </dl>
                    </section>

                    <div className="grid grid-cols-2 gap-3">
                        {[
                            { href: "/customer/schedule#history", icon: Camera, label: "Service photos" },
                            { href: "/customer/messages?topic=missed-pickup#new-message", icon: CircleAlert, label: "Report a missed pickup" },
                        ].map((item) => (
                            <Link key={item.href} href={item.href} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:bg-white/[0.07]">
                                <item.icon className="h-5 w-5 text-amber-300" />
                                <span className="mt-2 block text-sm font-semibold">{item.label}</span>
                            </Link>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
