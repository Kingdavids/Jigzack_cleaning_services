import { absoluteUrl } from "@/lib/seo";

// The "Open in the app" button under a Telegram message. It is an ordinary link
// to a page of the app: on a phone where the app is installed, the phone hands
// it to the app, and otherwise it opens in the browser.

export type TelegramLink = { label: string; path: string };

export const OPEN_APP = "Open in the app";

// Only pages of this site: a path that starts with one slash, never an address
// of another site or a scheme such as javascript:.
export const isAppPath = (path: unknown): path is string =>
    typeof path === "string" && /^\/(?!\/)[\w\-./?=&%#]*$/.test(path) && !path.includes("..");

// The inline keyboard Telegram wants, one button per row, at most three.
export function linkButtons(links: TelegramLink[]) {
    const rows = links
        .filter((link) => isAppPath(link.path))
        .slice(0, 3)
        .map((link) => [{ text: link.label.slice(0, 40), url: absoluteUrl(link.path) }]);

    return rows.length ? { inline_keyboard: rows } : undefined;
}

// Where a question's answer is best followed up in the app.
const TOPICS: { words: RegExp; path: string; label: string }[] = [
    { words: /\b(owe|owes|owed|owing|unpaid|invoice|invoices|payment|payments|paid|collected|collect|money|revenue|income|transfer|transfers|receipt|receipts)\b/i, path: "/admin/payments", label: "Open payments" },
    { words: /\b(expense|expenses|spent|spending)\b/i, path: "/admin/expenses", label: "Open expenses" },
    { words: /\b(sign ?up|signups|approval|approvals|approve|pending)\b/i, path: "/admin/approvals", label: "Open approvals" },
    { words: /\b(pickup|pickups|driver|drivers|task|tasks|schedule|today|overdue|serviced)\b/i, path: "/admin/tasks", label: "Open pickups" },
    { words: /\b(customer|customers|estate|estates|account|accounts)\b/i, path: "/admin/customers", label: "Open customers" },
];

export function linksForQuestion(question: string): TelegramLink[] {
    const topic = TOPICS.find((t) => t.words.test(question));

    return [{ label: topic?.label ?? OPEN_APP, path: topic?.path ?? "/admin" }];
}

// One button per different page the alerts point to, or one to the dashboard.
export function linksForAlerts(alerts: { title: string; href?: string | null }[]): TelegramLink[] {
    const seen = new Set<string>();
    const links: TelegramLink[] = [];

    for (const alert of alerts) {
        if (!isAppPath(alert.href) || seen.has(alert.href)) continue;
        seen.add(alert.href);
        links.push({ label: alerts.length === 1 ? OPEN_APP : alert.title, path: alert.href });
    }

    return links.length ? links.slice(0, 3) : [{ label: OPEN_APP, path: "/admin" }];
}

export const DASHBOARD_LINK: TelegramLink = { label: "Open the dashboard", path: "/admin" };
