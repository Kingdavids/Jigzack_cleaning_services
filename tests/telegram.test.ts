import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pickupState } from "@/lib/ai/assistant";
import { alertText, handleMessage } from "@/lib/telegram/assistant";
import { splitMessage } from "@/lib/telegram/bot";
import { createLinkCode, linkedAdmins, linkStatus } from "@/lib/telegram/links";

// Stands in for Telegram and records what would be sent. Nothing leaves here.
function standIn() {
    const sent: { chat_id: string; text?: string }[] = [];

    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        if (url.endsWith("/sendMessage")) sent.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ ok: true, result: {} }));
    });

    return sent;
}

type Row = Record<string, unknown>;

// Just enough of the database for these tables.
function fakeDatabase() {
    const tables: Record<string, Row[]> = {
        profiles: [
            { id: "boss", role: "admin", status: "approved" },
            { id: "other", role: "admin", status: "approved" },
            { id: "driver", role: "employee", status: "approved" },
        ],
        telegram_links: [],
    };

    const from = (table: string) => {
        const filters: ((row: Row) => boolean)[] = [];
        let change: Row | null = null;
        let remove = false;

        const run = () => {
            const hits = tables[table].filter((row) => filters.every((f) => f(row)));
            if (remove) tables[table] = tables[table].filter((row) => !hits.includes(row));
            else if (change) hits.forEach((row) => Object.assign(row, change));

            return { data: hits.map((row) => ({ ...row })), error: null };
        };

        const query = {
            select: () => query,
            eq: (column: string, value: unknown) => (filters.push((r) => String(r[column]) === String(value)), query),
            in: (column: string, values: unknown[]) => (filters.push((r) => values.includes(r[column])), query),
            not: (column: string) => (filters.push((r) => r[column] != null), query),
            gt: (column: string, value: string) => (filters.push((r) => r[column] != null && String(r[column]) > value), query),
            update: (values: Row) => ((change = values), query),
            delete: () => ((remove = true), query),
            upsert: async (values: Row) => {
                const existing = tables[table].find((r) => r.profile_id === values.profile_id);
                if (existing) Object.assign(existing, values);
                else tables[table].push({ ...values });
                return { error: null };
            },
            maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
            then: (resolve: (value: ReturnType<typeof run>) => unknown) => resolve(run()),
        };

        return query;
    };

    return { tables, db: { from } as unknown as SupabaseClient };
}

const message = (id: number, text: string, type = "private") => ({ chat: { id, type, username: "ade" }, text });

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("connecting a phone", () => {
    it("connects the admin whose link was tapped, once", async () => {
        const sent = standIn();
        const { db } = fakeDatabase();
        const code = await createLinkCode(db, "boss");

        await handleMessage(db, message(111, `/start ${code}`));
        await handleMessage(db, message(222, `/start ${code}`));

        expect(sent[0].text).toContain("Connected.");
        expect(sent[1].text).toContain("expired");
        expect((await linkedAdmins(db)).map((a) => [a.id, a.chatId])).toEqual([["boss", "111"]]);
        expect(await linkStatus(db, "boss")).toEqual({ ready: true, connected: true, name: "@ade" });
    });

    it("refuses an old code, and an account that is not an admin", async () => {
        const sent = standIn();
        const { db, tables } = fakeDatabase();

        const old = await createLinkCode(db, "boss");
        tables.telegram_links[0].code_expires_at = "2000-01-01T00:00:00.000Z";
        await handleMessage(db, message(111, `/start ${old}`));
        await handleMessage(db, message(111, `/start ${await createLinkCode(db, "driver")}`));

        expect(sent.map((s) => s.text?.includes("expired"))).toEqual([true, true]);
        expect(await linkedAdmins(db)).toEqual([]);
    });

    it("moves a phone to the newest account that connects it", async () => {
        standIn();
        const { db } = fakeDatabase();

        await handleMessage(db, message(111, `/start ${await createLinkCode(db, "boss")}`));
        await handleMessage(db, message(111, `/start ${await createLinkCode(db, "other")}`));

        expect((await linkedAdmins(db)).map((a) => a.id)).toEqual(["other"]);
    });
});

describe("who the Telegram bot talks to", () => {
    it("tells a stranger nothing about the business", async () => {
        const sent = standIn();
        await handleMessage(fakeDatabase().db, message(999, "Who owes us money?"));

        expect(sent).toHaveLength(1);
        expect(sent[0].text).toContain("private bot");
    });

    it("stops when the admin is removed, or asks it to", async () => {
        const sent = standIn();
        const { db, tables } = fakeDatabase();
        await handleMessage(db, message(111, `/start ${await createLinkCode(db, "boss")}`));

        tables.profiles[0].status = "rejected";
        await handleMessage(db, message(111, "/help"));
        expect(sent[1].text).toContain("private bot");

        tables.profiles[0].status = "approved";
        await handleMessage(db, message(111, "/stop"));
        expect(sent[2].text).toContain("Disconnected");
        expect(await linkedAdmins(db)).toEqual([]);
    });

    it("ignores groups", async () => {
        const sent = standIn();
        await handleMessage(fakeDatabase().db, message(111, "/start", "group"));

        expect(sent).toHaveLength(0);
    });
});

describe("what the bot sends", () => {
    it("groups alerts that arrive together", () => {
        const alerts = Array.from({ length: 18 }, (_, i) => ({ id: String(i), title: `Alert ${i}`, body: i ? null : "Details" }));
        const text = alertText(alerts);

        expect(text).toContain("Alert 0\nDetails");
        expect(text).toContain("and 3 more");
        expect(text).not.toContain("Alert 17");
    });

    it("breaks long messages between lines", () => {
        const pieces = splitMessage("aaaa\nbbbb\ncccc", 10);

        expect(pieces).toEqual(["aaaa\nbbbb", "cccc"]);
        expect(splitMessage("x".repeat(25), 10)).toEqual(["x".repeat(10), "x".repeat(10), "x".repeat(5)]);
    });

    it("says plainly whether a driver marked a pickup", () => {
        const task = { status: "completed", scheduled_date: "2026-12-12", employee_id: "d", completed_at: "2026-12-12T16:00:00+00:00" };

        expect(pickupState(task)).toContain("not marked by a driver");
        expect(pickupState({ ...task, status: "pending", completed_at: null })).toBe("pending");
    });
});
