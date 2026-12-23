// A brake on how often the app may call the AI, so a stolen admin login or
// phone, or a stuck loop, can only ever run up a small bill. It counts every
// call from this server, whoever asked. The counts live in memory, so a
// restart starts them again, which is fine for a safety limit.
//
// Set AI_MAX_PER_HOUR and AI_MAX_PER_DAY on the server to change the limits.

export class AiLimitError extends Error {
    constructor(public readonly window: "hour" | "day") {
        super(`AI call limit reached for this ${window}`);
        this.name = "AiLimitError";
    }
}

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

const calls: number[] = [];

function limit(name: string, fallback: number) {
    const value = Number(process.env[name]);

    return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

// Records a call, or throws if the hour or the day is already full.
export function takeAiCall(now = Date.now()) {
    while (calls.length && now - calls[0] > DAY) calls.shift();

    if (calls.length >= limit("AI_MAX_PER_DAY", 150)) throw new AiLimitError("day");
    if (calls.filter((at) => now - at <= HOUR).length >= limit("AI_MAX_PER_HOUR", 40)) throw new AiLimitError("hour");

    calls.push(now);
}

export function resetAiLimit() {
    calls.length = 0;
}
