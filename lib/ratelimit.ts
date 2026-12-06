// In-memory sliding-window rate limit, per key (the client IP for /api/ask).
// It lives in one server instance's memory: on serverless hosting each warm instance counts
// separately. That is enough to stop accidental hammering of the free LLM tiers (DECISIONS.md).

export type RateLimiter = { check: (key: string) => { ok: boolean; retryAfterMs: number } };

export function createRateLimiter({ limit = 5, windowMs = 60_000, now = Date.now, maxKeys = 10_000 } = {}): RateLimiter {
  const hits = new Map<string, number[]>();
  return {
    check(key) {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((h) => h > t - windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { ok: false, retryAfterMs: recent[0] + windowMs - t };
      }
      recent.push(t);
      hits.delete(key); // re-insert so the Map stays ordered by last use
      hits.set(key, recent);
      if (hits.size > maxKeys) hits.delete(hits.keys().next().value!); // drop the least recently used key
      return { ok: true, retryAfterMs: 0 };
    },
  };
}
