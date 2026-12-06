import { describe, expect, it } from "vitest";
import { createRateLimiter } from "../lib/ratelimit";

function clock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe("createRateLimiter", () => {
  it("allows 5 requests a minute per key and blocks the 6th", () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 5, windowMs: 60_000, now: c.now });
    for (let i = 0; i < 5; i++) expect(rl.check("1.1.1.1").ok).toBe(true);
    expect(rl.check("1.1.1.1")).toEqual({ ok: false, retryAfterMs: 60_000 });
  });

  it("counts each key separately", () => {
    const rl = createRateLimiter({ limit: 1, now: clock().now });
    expect(rl.check("a").ok).toBe(true);
    expect(rl.check("b").ok).toBe(true);
    expect(rl.check("a").ok).toBe(false);
  });

  it("is a sliding window: a slot frees exactly one window after its request", () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 60_000, now: c.now });
    rl.check("k"); // t=0
    c.advance(30_000);
    rl.check("k"); // t=30s
    expect(rl.check("k")).toEqual({ ok: false, retryAfterMs: 30_000 });
    c.advance(29_999);
    expect(rl.check("k").ok).toBe(false);
    c.advance(1); // t=60s: the t=0 request has left the window
    expect(rl.check("k").ok).toBe(true);
    expect(rl.check("k").ok).toBe(false);
  });

  it("blocked requests don't extend the block", () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1_000, now: c.now });
    rl.check("k");
    for (let i = 0; i < 10; i++) rl.check("k");
    c.advance(1_000);
    expect(rl.check("k").ok).toBe(true);
  });

  it("forgets the least recently used key past maxKeys", () => {
    const rl = createRateLimiter({ limit: 1, maxKeys: 2, now: clock().now });
    rl.check("a");
    rl.check("b");
    rl.check("c"); // evicts "a"
    expect(rl.check("a").ok).toBe(true);
    expect(rl.check("c").ok).toBe(false);
  });
});
