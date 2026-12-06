import { AskRequest, MESSAGES, askContext, eventLabel, eventQuestions, suggestedQuestions, type AskResponse } from "./ask";
import { generateJson, type LlmOptions } from "./llm";
import { askTask } from "./prompts";
import { createRateLimiter, type RateLimiter } from "./ratelimit";
import { REPLAY_END, REPLAY_START, formatIST } from "./replay";
import { events } from "./schema";

// Server-only POST /api/ask logic. app/api/ask/route.ts is a thin wrapper, so this can be tested
// with a mocked fetch and a fresh rate limiter.

export function clientIp(req: Request): string {
  return req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)));
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

type Deps = { limiter?: RateLimiter; llm?: LlmOptions; timeoutMs?: number; log?: (msg: string) => void };

export function createAskHandler({ limiter = createRateLimiter(), llm = {}, timeoutMs = 10_000, log = console.error }: Deps = {}) {
  return async function POST(req: Request): Promise<Response> {
    const reply = (body: AskResponse, status: number, headers: Record<string, string> = {}) =>
      Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

    let body: unknown = null;
    try {
      body = await req.json();
    } catch {
      // handled as an invalid request below
    }
    // Suggestions use the client's replay time when it is usable, so they never mention the future.
    const rawT = (body as { t?: unknown } | null)?.t;
    const t = typeof rawT === "number" && rawT >= REPLAY_START && rawT <= REPLAY_END ? rawT : REPLAY_START;
    // Asked from an event's page: suggest questions about that event (unknown ids fall back).
    const rawId = (body as { eventId?: unknown } | null)?.eventId;
    const suggest = () => (typeof rawId === "string" ? eventQuestions(rawId, t) : suggestedQuestions(t));
    const fail = (message: string) => ({ ok: false as const, message, suggestions: suggest() });

    const limit = limiter.check(clientIp(req));
    if (!limit.ok) return reply(fail(MESSAGES.rateLimited), 429, { "retry-after": String(Math.ceil(limit.retryAfterMs / 1000)) });

    const parsed = AskRequest.safeParse(body);
    if (!parsed.success) return reply(fail(MESSAGES.invalid), 400);

    const focus = events.find((e) => e.id === parsed.data.eventId);
    const task = askTask(parsed.data.question, askContext(parsed.data.t), focus && eventLabel(focus));
    try {
      const g = await withTimeout(generateJson(task.prompt, task.schema, { timeoutMs: Math.min(8_000, timeoutMs), log, ...llm }), timeoutMs);
      return reply({ ok: true, answer: g.data.answer, asOf: formatIST(parsed.data.t) }, 200);
    } catch (err) {
      // Logged on the server only; the client never sees a raw error.
      log(`ask: ${err instanceof Error ? err.message : String(err)}`);
      return reply(fail(MESSAGES.failed), 503);
    }
  };
}
