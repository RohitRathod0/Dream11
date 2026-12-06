import { describe, expect, it, vi } from "vitest";
import { createAskHandler, clientIp } from "../lib/askHandler";
import { createRateLimiter } from "../lib/ratelimit";
import { MESSAGES } from "../lib/ask";
import { MID, WINDOW_END } from "./helpers";

const env = { GEMINI_API_KEY: "g-key", GROQ_API_KEY: "q-key" };
const gemini = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });

const post = (body: unknown, ip = "1.2.3.4") =>
  new Request("http://localhost/api/ask", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `${ip}, 10.0.0.1` }, body: typeof body === "string" ? body : JSON.stringify(body) });

function setup(fetchImpl: typeof fetch, over: Parameters<typeof createAskHandler>[0] = {}) {
  const log = vi.fn();
  const handler = createAskHandler({ limiter: createRateLimiter({ limit: 5 }), llm: { env, fetch: fetchImpl }, log, ...over });
  return { handler, log };
}

describe("POST /api/ask", () => {
  it("answers with the model's text and the replay time", async () => {
    const f = vi.fn<typeof fetch>(async () => gemini('{"answer":"India have 18 golds."}'));
    const { handler } = setup(f);
    const res = await handler(post({ question: "How many golds?", t: MID }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, answer: "India have 18 golds.", asOf: "12:00" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("grounds the prompt in the data at t only: an event ending after t is absent from the context", async () => {
    const f = vi.fn<typeof fetch>(async () => gemini('{"answer":"ok"}'));
    const { handler } = setup(f);
    await handler(post({ question: "Who won the hockey final?", t: MID }));
    const sent = String(f.mock.calls[0][1]?.body);
    expect(sent).not.toContain("India beat Malaysia"); // hockey ends 17:18; check no result text leaks
    expect(sent).not.toMatch(/Men's hockey final[^}]*"result"/);
    expect(sent).toContain("12:00 IST");
  });

  it("asked from an event's page: the prompt names that event, and failures suggest questions about it", async () => {
    const f = vi.fn<typeof fetch>(async () => gemini('{"answer":"ok"}'));
    const { handler } = setup(f);
    await handler(post({ question: "Who won?", t: WINDOW_END, eventId: "glf-m-ind" }));
    const sent = String(f.mock.calls[0][1]?.body);
    expect(sent).toContain("the golf men's individual stroke play");
    expect(sent).toContain("askedAbout");

    const down = setup(vi.fn<typeof fetch>(async () => new Response("err", { status: 500 })));
    const res = await down.handler(post({ question: "Who won?", t: WINDOW_END, eventId: "glf-m-ind" }));
    expect(res.status).toBe(503);
    expect((await res.json()).suggestions[0]).toBe("How did India do in the golf men's individual stroke play?");
  });

  it("rejects an unknown event id with a friendly 400 and no model call", async () => {
    const f = vi.fn<typeof fetch>(async () => gemini('{"answer":"ok"}'));
    const { handler } = setup(f);
    const res = await handler(post({ question: "Who won?", t: MID, eventId: "nope" }));
    expect(res.status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it("allows 5 requests a minute per IP, then answers 429 with a friendly message and 3 suggestions", async () => {
    const f = vi.fn<typeof fetch>(async () => gemini('{"answer":"ok"}'));
    const { handler } = setup(f);
    for (let i = 0; i < 5; i++) expect((await handler(post({ question: "hi", t: MID }))).status).toBe(200);
    const res = await handler(post({ question: "hi", t: MID }));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, message: MESSAGES.rateLimited });
    expect(body.suggestions).toHaveLength(3);
    expect(f).toHaveBeenCalledTimes(5); // the blocked request never reached the model
    expect((await handler(post({ question: "hi", t: MID }, "5.6.7.8"))).status).toBe(200); // other IPs unaffected
  });

  it("rejects invalid input with a friendly 400 and no model call", async () => {
    const f = vi.fn<typeof fetch>();
    const { handler } = setup(f);
    for (const bad of [{ question: "x".repeat(201), t: MID }, { question: "", t: MID }, { question: "hi", t: 0 }, "not json"]) {
      const res = await handler(post(bad));
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ ok: false, message: MESSAGES.invalid, suggestions: expect.any(Array) });
    }
    expect(f).not.toHaveBeenCalled();
  });

  it("when both providers fail: friendly 503, suggestions, raw error only in the server log", async () => {
    const f = vi.fn<typeof fetch>(async () => new Response("upstream exploded: secret details", { status: 500 }));
    const { handler, log } = setup(f);
    const res = await handler(post({ question: "hi", t: WINDOW_END }));
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toMatch(/HTTP 500|exploded|gemini|groq/i);
    expect(JSON.parse(text)).toMatchObject({ ok: false, message: MESSAGES.failed });
    expect(JSON.parse(text).suggestions).toHaveLength(3);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/all providers failed/));
  });

  it("works with no API keys at all: friendly failure, no request made", async () => {
    const f = vi.fn<typeof fetch>();
    const handler = createAskHandler({ limiter: createRateLimiter(), llm: { env: {}, fetch: f }, log: () => {} });
    const res = await handler(post({ question: "hi", t: MID }));
    expect(res.status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });

  it("gives up after the 10 s budget with a friendly 503", async () => {
    const f = vi.fn<typeof fetch>(() => new Promise<Response>(() => {})); // never answers
    const { handler, log } = setup(f, { timeoutMs: 30 });
    const res = await handler(post({ question: "hi", t: MID }));
    expect(res.status).toBe(503);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/timed out/));
  });

  it("an off-schema model answer is retried once, then fails friendly", async () => {
    const f = vi.fn<typeof fetch>(async () => gemini('{"wrong":"shape"}'));
    const { handler } = setup(f, { llm: { env: { GEMINI_API_KEY: "g" }, fetch: f } });
    expect((await handler(post({ question: "hi", t: MID }))).status).toBe(503);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe("clientIp", () => {
  it("prefers x-real-ip, then the first x-forwarded-for entry", () => {
    expect(clientIp(new Request("http://x", { headers: { "x-real-ip": "9.9.9.9", "x-forwarded-for": "1.1.1.1" } }))).toBe("9.9.9.9");
    expect(clientIp(new Request("http://x", { headers: { "x-forwarded-for": "1.1.1.1, 2.2.2.2" } }))).toBe("1.1.1.1");
    expect(clientIp(new Request("http://x"))).toBe("unknown");
  });
});
