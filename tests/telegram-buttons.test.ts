import { afterEach, describe, expect, it, vi } from "vitest";
import { isAppPath, linkButtons, linksForAlerts, linksForQuestion } from "@/lib/telegram/deeplinks";
import { sendTelegram } from "@/lib/telegram/bot";
import { alertText } from "@/lib/telegram/assistant";

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

type Sent = { text: string; reply_markup?: { inline_keyboard: { text: string; url: string }[][] } };

function telegram(refuseButtons = false) {
    const sent: Sent[] = [];
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body)) as Sent;
        if (refuseButtons && body.reply_markup) return new Response(JSON.stringify({ ok: false, description: "Bad Request: wrong HTTP URL" }), { status: 400 });
        sent.push(body);
        return new Response(JSON.stringify({ ok: true, result: {} }));
    });
    return sent;
}

describe("links back to the app", () => {
    it("accepts only pages of this site", () => {
        for (const ok of ["/admin", "/admin/payments?month=2026-12", "/customer/messages#latest"]) expect(isAppPath(ok), ok).toBe(true);
        for (const bad of ["https://evil.com", "//evil.com", "javascript:alert(1)", "admin", "/a/../b", "", null, undefined, 5]) expect(isAppPath(bad), String(bad)).toBe(false);
    });

    it("builds buttons with full addresses, three at most, skipping bad ones", () => {
        const buttons = linkButtons([
            { label: "One", path: "/admin/payments" },
            { label: "Bad", path: "https://evil.com" },
            { label: "Two", path: "/admin/tasks" },
            { label: "Three", path: "/admin/expenses" },
            { label: "Four", path: "/admin" },
        ]);

        expect(buttons?.inline_keyboard.map((row) => row[0].text)).toEqual(["One", "Two", "Three"]);
        expect(buttons?.inline_keyboard[0][0].url).toBe("https://www.jigzackcleaningservices.com/admin/payments");
        expect(linkButtons([{ label: "x", path: "nope" }])).toBeUndefined();
    });

    it("points an answer at the page it is about", () => {
        expect(linksForQuestion("Who owes us the most?")[0].path).toBe("/admin/payments");
        expect(linksForQuestion("What pickups are there today?")[0].path).toBe("/admin/tasks");
        expect(linksForQuestion("Any expenses waiting?")[0].path).toBe("/admin/expenses");
        expect(linksForQuestion("hello")).toEqual([{ label: "Open in the app", path: "/admin" }]);
    });

    it("gives one alert its own page, several alerts a button each, and none the dashboard", () => {
        expect(linksForAlerts([{ title: "Payment", href: "/admin/payments" }])).toEqual([{ label: "Open in the app", path: "/admin/payments" }]);
        expect(
            linksForAlerts([
                { title: "Payment", href: "/admin/payments" },
                { title: "Another payment", href: "/admin/payments" },
                { title: "Signup", href: "/admin/approvals" },
            ]).map((l) => l.path)
        ).toEqual(["/admin/payments", "/admin/approvals"]);
        expect(linksForAlerts([{ title: "No page", href: null }])).toEqual([{ label: "Open in the app", path: "/admin" }]);
        expect(alertText([{ id: "1", title: "T", body: "B", href: "/admin" }])).toBe("T\nB");
    });
});

describe("sending with buttons", () => {
    it("puts the buttons under the last piece of a long message only", async () => {
        const sent = telegram();

        await sendTelegram("42", `${"a".repeat(3000)}\n${"b".repeat(3000)}`, [{ label: "Open in the app", path: "/admin" }]);

        expect(sent).toHaveLength(2);
        expect(sent[0].reply_markup).toBeUndefined();
        expect(sent[1].reply_markup?.inline_keyboard[0][0]).toMatchObject({ text: "Open in the app", url: "https://www.jigzackcleaningservices.com/admin" });
    });

    it("still delivers the message when Telegram refuses the buttons", async () => {
        const sent = telegram(true);
        vi.spyOn(console, "error").mockImplementation(() => undefined);

        await sendTelegram("42", "Hello", [{ label: "Open in the app", path: "/admin" }]);

        expect(sent).toHaveLength(1);
        expect(sent[0].text).toBe("Hello");
        expect(sent[0].reply_markup).toBeUndefined();
    });

    it("sends a plain message when there are no links", async () => {
        const sent = telegram();

        await sendTelegram("42", "Plain");

        expect(sent).toEqual([expect.objectContaining({ text: "Plain" })]);
        expect(sent[0].reply_markup).toBeUndefined();
    });
});
