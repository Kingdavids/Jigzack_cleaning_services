import { afterEach, describe, expect, it, vi } from "vitest";
import { askClaude } from "@/lib/ai/claude";
import { readReceipt } from "@/lib/ai/receipt";

// The request is checked against a stand-in for the API, so nothing is sent.
function standIn(content: unknown[], stop = "end_turn") {
    const sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];

    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
        sent.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(String(init.body)) });

        return new Response(
            JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content, stop_reason: stop, usage: { input_tokens: 1, output_tokens: 1 } }),
            { headers: { "content-type": "application/json" } }
        );
    });

    return sent;
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("asking Claude", () => {
    it("sends a receipt with the shape the answer must take", async () => {
        const sent = standIn([{ type: "text", text: '{"is_payment_receipt":true,"amount":5000}' }]);

        expect((await readReceipt("aGVsbG8=", "application/pdf")).amount).toBe(5000);

        const [request] = sent;
        const body = request.body as {
            model: string;
            fallbacks: string;
            output_config: { effort: string; format: { type: string } };
            messages: { content: { type: string }[] }[];
        };
        expect(request.url).toContain("/v1/messages");
        expect(request.headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
        expect(body.model).toBe("claude-opus-5-5");
        expect(body.fallbacks).toBe("default");
        expect(body.output_config).toMatchObject({ effort: "medium", format: { type: "json_schema" } });
        expect(body.messages[0].content.map((block) => block.type)).toEqual(["document", "text"]);
    });

    it("leaves the fallback off for Haiku", async () => {
        const sent = standIn([{ type: "text", text: "Fine." }]);
        vi.stubEnv("AI_MODEL", "claude-haiku-5-5");

        await askClaude({ system: "s", content: "c" });

        expect(sent[0].body.model).toBe("claude-haiku-5-5");
        expect(sent[0].body).not.toHaveProperty("fallbacks");
        expect(sent[0].headers.get("anthropic-beta")).toBeNull();
    });

    it("keeps only what the model that answered wrote", async () => {
        standIn([
            { type: "text", text: "Half an ans" },
            { type: "fallback", from: { model: "a" }, to: { model: "b" } },
            { type: "text", text: "The answer." },
        ]);

        expect(await askClaude({ system: "s", content: "c" })).toBe("The answer.");
    });

    it("does not pass off a cut-short answer as complete", async () => {
        standIn([{ type: "text", text: "Half" }], "max_tokens");

        await expect(askClaude({ system: "s", content: "c" })).rejects.toThrow("max_tokens");
    });
});
