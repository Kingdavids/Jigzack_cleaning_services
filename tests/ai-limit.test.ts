import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiLimitError, resetAiLimit, takeAiCall } from "@/lib/ai/limit";
import { aiErrorMessage, askClaude } from "@/lib/ai/claude";

beforeEach(resetAiLimit);
afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe("the AI call limit", () => {
    it("allows 40 calls in an hour and refuses the 41st", () => {
        const now = 1_000_000_000;
        for (let i = 0; i < 40; i++) takeAiCall(now + i);

        expect(() => takeAiCall(now + 100)).toThrow(AiLimitError);
        expect(() => takeAiCall(now + 100)).toThrowError(expect.objectContaining({ window: "hour" }));
    });

    it("lets calls through again once an hour has passed", () => {
        const now = 1_000_000_000;
        for (let i = 0; i < 40; i++) takeAiCall(now);

        expect(() => takeAiCall(now + 61 * 60_000)).not.toThrow();
    });

    it("stops at 150 calls in a day, even when spread across hours", () => {
        const now = 1_000_000_000;
        // Thirty a time, three quarters of an hour apart in each hour block, five blocks.
        for (let block = 0; block < 5; block++) for (let i = 0; i < 30; i++) takeAiCall(now + block * 65 * 60_000 + i);

        expect(() => takeAiCall(now + 6 * 65 * 60_000)).toThrowError(expect.objectContaining({ window: "day" }));
    });

    it("can be changed with AI_MAX_PER_HOUR, and ignores nonsense", () => {
        vi.stubEnv("AI_MAX_PER_HOUR", "2");
        takeAiCall(1);
        takeAiCall(2);
        expect(() => takeAiCall(3)).toThrow(AiLimitError);

        resetAiLimit();
        vi.stubEnv("AI_MAX_PER_HOUR", "banana");
        for (let i = 0; i < 40; i++) takeAiCall(i);
        expect(() => takeAiCall(41)).toThrow(AiLimitError);
    });

    it("refuses before anything is sent to the API, with a plain message", async () => {
        const sent: string[] = [];
        vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
        vi.stubEnv("AI_MAX_PER_HOUR", "1");
        vi.stubGlobal("fetch", async (url: string | URL) => {
            sent.push(String(url));
            return new Response(
                JSON.stringify({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: "ok" }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }),
                { headers: { "content-type": "application/json" } }
            );
        });

        await askClaude({ system: "s", content: "c" });
        const refused = await askClaude({ system: "s", content: "c" }).catch((e) => e);

        expect(sent).toHaveLength(1);
        expect(refused).toBeInstanceOf(AiLimitError);
        expect(aiErrorMessage(refused)).toMatch(/limit for this hour/);
    });

    it("asks for no more than 8000 tokens a call", async () => {
        let body: Record<string, unknown> = {};
        vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
        vi.stubGlobal("fetch", async (_url: string | URL, init: RequestInit) => {
            body = JSON.parse(String(init.body));
            return new Response(
                JSON.stringify({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: "ok" }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }),
                { headers: { "content-type": "application/json" } }
            );
        });

        await askClaude({ system: "s", content: "c" });

        expect(body.max_tokens).toBe(8000);
    });
});
