import { z } from "zod";
import { MESSAGES } from "../ask";
import { clientIp } from "../askHandler";
import { generateJson, type LlmOptions } from "../llm";
import { createRateLimiter, type RateLimiter } from "../ratelimit";
import { formatIST } from "../replay";
import { liveAskTask } from "./prompts";
import type { LiveService } from "./service";
import { LIVE_MAX_QUESTION, liveSuggestions, type LiveAskResponse } from "./view";

// Server-only POST /api/live/ask: Ask, grounded in the cached India matches. It reuses the
// feed cache, so a question never spends CricAPI quota beyond the normal refresh.

const LiveAskRequest = z.object({ question: z.string().trim().min(1).max(LIVE_MAX_QUESTION) });

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)));
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

type Deps = { service: LiveService; limiter?: RateLimiter; llm?: LlmOptions; timeoutMs?: number; now?: () => number; log?: (msg: string) => void };

export function createLiveAskHandler({ service, limiter = createRateLimiter(), llm = {}, timeoutMs = 10_000, now = Date.now, log = console.error }: Deps) {
  return async function POST(req: Request): Promise<Response> {
    const reply = (body: LiveAskResponse, status: number, headers: Record<string, string> = {}) =>
      Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

    const limit = limiter.check(clientIp(req));
    const feed = await service.matches();
    const fail = (message: string) => ({ ok: false as const, message, suggestions: liveSuggestions(feed.matches) });
    if (!limit.ok) return reply(fail(MESSAGES.rateLimited), 429, { "retry-after": String(Math.ceil(limit.retryAfterMs / 1000)) });

    const parsed = LiveAskRequest.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(fail(MESSAGES.invalid), 400);
    if (!feed.configured) return reply(fail(MESSAGES.failed), 503);

    const asOf = formatIST(feed.at ?? now());
    const task = liveAskTask(parsed.data.question, feed.matches, asOf);
    try {
      const g = await withTimeout(generateJson(task.prompt, task.schema, { timeoutMs: Math.min(8_000, timeoutMs), log, ...llm }), timeoutMs);
      return reply({ ok: true, answer: g.data.answer, asOf }, 200);
    } catch (err) {
      log(`live ask: ${err instanceof Error ? err.message : String(err)}`);
      return reply(fail(MESSAGES.failed), 503);
    }
  };
}
