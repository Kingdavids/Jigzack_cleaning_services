import Anthropic from "@anthropic-ai/sdk";
import { AiLimitError, takeAiCall } from "@/lib/ai/limit";

// The one place the app talks to Claude. AI features stay hidden until
// ANTHROPIC_API_KEY is set. AI_MODEL changes the model without a code change.
export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const aiModel = () => process.env.AI_MODEL || "claude-opus-5-5";

export async function askClaude({
    system,
    content,
    schema,
}: {
    system: string;
    content: string | Anthropic.Beta.BetaContentBlockParam[];
    // A JSON schema, when the answer must come back as data.
    schema?: Record<string, unknown>;
}): Promise<string> {
    // Counted before anything is sent, so a refused call costs nothing.
    takeAiCall();

    const model = aiModel();
    const client = new Anthropic({ timeout: 60_000, maxRetries: 1 });

    // If the model declines a request, the API answers with another one in the
    // same call. Haiku has no such fallback.
    const fallback = model.includes("haiku")
        ? {}
        : { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };

    const response = await client.beta.messages.create({
        model,
        max_tokens: 8000,
        system,
        messages: [{ role: "user", content }],
        output_config: { effort: "medium", ...(schema ? { format: { type: "json_schema" as const, schema } } : {}) },
        ...fallback,
    });

    if (response.stop_reason !== "end_turn") throw new Error(`Claude stopped early: ${response.stop_reason}`);

    // After a fallback, only what the model that answered wrote counts.
    const from = response.content.map((block) => block.type).lastIndexOf("fallback") + 1;

    return response.content
        .slice(from)
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("")
        .trim();
}

// What to tell an admin when a request to Claude fails.
export function aiErrorMessage(error: unknown) {
    if (error instanceof AiLimitError) return error.window === "hour" ? "The AI has reached its limit for this hour. Please try again later." : "The AI has reached its limit for today. It starts again tomorrow.";
    if (error instanceof Anthropic.AuthenticationError) return "The AI key is not accepted. Check ANTHROPIC_API_KEY.";
    if (error instanceof Anthropic.PermissionDeniedError) return "This AI account is not allowed to do that.";
    if (error instanceof Anthropic.RateLimitError) return "The AI is busy. Try again in a minute.";

    return "The AI could not do this just now. Please try again.";
}
