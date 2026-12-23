import { jsPDF } from "jspdf";
import { BUSINESS } from "@/lib/config/business";
import type { MonthBilling, Receipt, ReceiptSummary } from "@/lib/finance/inflow";
import type { Period } from "@/lib/finance/period";

// The money-received report as a PDF. Built entirely from the figures worked
// out in code, so nothing in it is written by the AI. The PDF's built-in fonts
// have no naira sign, so amounts read "NGN 6,052,500".

export const ngn = (value: number) => `NGN ${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

const longDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

const MARGIN = 14;
const PAGE_HEIGHT = 297;
const RIGHT = 210 - MARGIN;
const KIND_LABEL: Record<Receipt["kind"], string> = { "part payment": "Part payment", "advance payment": "Advance payment", "paid in full": "Invoice paid in full" };

export type InflowReport = {
    period: Period;
    receipts: Receipt[];
    summary: ReceiptSummary;
    // Only for a whole month.
    billing: MonthBilling | null;
    // When the report was made, as a readable Lagos date and time.
    madeAt: string;
};

export function buildInflowPdf(report: InflowReport): Uint8Array {
    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    let y = 0;

    const room = (needed: number) => {
        if (y + needed <= PAGE_HEIGHT - 16) return;
        doc.addPage();
        y = 20;
    };

    const heading = (text: string) => {
        room(14);
        y += 4;
        doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(20, 20, 20).text(text, MARGIN, y);
        y += 2;
        doc.setDrawColor(220, 220, 220).line(MARGIN, y, RIGHT, y);
        y += 6;
    };

    const line = (left: string, right: string, bold = false) => {
        room(6);
        doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(10).setTextColor(40, 40, 40);
        doc.text(left, MARGIN, y);
        doc.text(right, RIGHT, y, { align: "right" });
        y += 6;
    };

    const note = (text: string) => {
        doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(100, 100, 100);
        const rows = doc.splitTextToSize(text, RIGHT - MARGIN) as string[];
        room(rows.length * 4.5 + 2);
        doc.text(rows, MARGIN, y);
        y += rows.length * 4.5 + 2;
    };

    // Title
    doc.setFillColor(245, 158, 11).rect(0, 0, 210, 6, "F");
    y = 20;
    doc.setFont("helvetica", "bold").setFontSize(18).setTextColor(20, 20, 20).text("Money received", MARGIN, y);
    y += 7;
    doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(90, 90, 90);
    doc.text(BUSINESS.name, MARGIN, y);
    y += 5;
    const span = report.period.fromDay === report.period.toDay ? longDate(report.period.fromDay) : `${longDate(report.period.fromDay)} to ${longDate(report.period.toDay)}`;
    doc.text(`${report.period.label}: ${span}`, MARGIN, y);
    y += 5;
    doc.text(`Prepared ${report.madeAt}`, MARGIN, y);
    y += 4;

    // Summary
    heading("Summary");
    line(`Total received (${report.summary.count} ${report.summary.count === 1 ? "payment" : "payments"})`, ngn(report.summary.total), true);

    if (report.summary.byKind.length) {
        y += 1;
        doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(100, 100, 100).text("HOW THAT TOTAL IS MADE UP", MARGIN, y);
        y += 6;
        for (const row of report.summary.byKind) line(`${KIND_LABEL[row.kind]} (${row.count})`, ngn(row.total));
        note(
            `${report.summary.byKind.map((row) => ngn(row.total)).join(" + ")} = ${ngn(report.summary.total)}. This is the same way the dashboard's Collected card is worked out. An invoice paid from an advance payment is not counted twice.`
        );
    }

    // What the invoices for the month add up to
    if (report.billing) {
        const b = report.billing;
        heading(`Expected from the ${b.month} invoices`);
        line(`Invoices generated for ${b.month}`, String(b.invoices));
        line("Service charges", ngn(b.serviceCharges));
        line("Earlier balances carried onto these invoices", ngn(b.arrearsCarried));
        line("Total due on these invoices", ngn(b.totalDue), true);
        line("Received so far against them", ngn(b.receivedAgainstThem));
        line("Still to come in", ngn(b.stillToCome), true);
        note(
            `${b.fullyPaid} of ${b.invoices} invoices are fully paid. The total received above can be more or less than what has come in against these invoices, because it also counts payments for older invoices and advance payments.`
        );
    }

    // By day
    if (report.summary.byDay.length > 1 && report.summary.byDay.length <= 45) {
        heading("By day");
        for (const row of report.summary.byDay) line(`${shortDate(row.day)} (${row.count} ${row.count === 1 ? "payment" : "payments"})`, ngn(row.total));
    }

    // Every payment
    heading("Who paid, and when");

    if (report.receipts.length === 0) {
        note("No payments were recorded in this period.");
    } else {
        const columns = { date: MARGIN, who: MARGIN + 22, kind: MARGIN + 100, amount: RIGHT };
        const header = () => {
            doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(100, 100, 100);
            doc.text("DATE", columns.date, y);
            doc.text("PAID BY", columns.who, y);
            doc.text("TYPE", columns.kind, y);
            doc.text("AMOUNT", columns.amount, y, { align: "right" });
            y += 5;
        };

        room(14);
        header();

        for (const receipt of report.receipts) {
            const who = doc.setFont("helvetica", "normal").setFontSize(9.5).splitTextToSize(receipt.payer, 76) as string[];
            const detail = [receipt.invoiceMonth, receipt.method].filter(Boolean).join(", ");
            const height = Math.max(who.length, 1) * 4.6 + (detail ? 3.8 : 0) + 1.6;

            if (y + height > PAGE_HEIGHT - 16) {
                doc.addPage();
                y = 20;
                header();
            }

            doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(30, 30, 30);
            doc.text(shortDate(receipt.day), columns.date, y);
            doc.text(who, columns.who, y);
            doc.text(KIND_LABEL[receipt.kind], columns.kind, y);
            doc.text(ngn(receipt.amount), columns.amount, y, { align: "right" });

            if (detail) {
                doc.setFontSize(8).setTextColor(120, 120, 120);
                doc.text(doc.splitTextToSize(detail, 76)[0] as string, columns.who, y + who.length * 4.6 - 0.6);
            }

            y += height;
            doc.setDrawColor(238, 238, 238).line(MARGIN, y - 2.4, RIGHT, y - 2.4);
        }

        line("Total", ngn(report.summary.total), true);
    }

    // Footer on every page
    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
        doc.setPage(page);
        doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(140, 140, 140);
        doc.text(`${BUSINESS.shortName}. Figures come straight from the app's payment records.`, MARGIN, PAGE_HEIGHT - 8);
        doc.text(`Page ${page} of ${pages}`, RIGHT, PAGE_HEIGHT - 8, { align: "right" });
    }

    return new Uint8Array(doc.output("arraybuffer"));
}
