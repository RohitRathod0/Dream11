import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { DEFAULT_MODELS, LlmError, generate, generateJson, parseJson } from "../lib/llm";

const prompt = { system: "sys", user: "usr" };
const env = { GEMINI_API_KEY: "g-key", GROQ_API_KEY: "q-key" };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const gemini = (text: string) => json({ candidates: [{ content: { parts: [{ text }] } }] });
const groq = (text: string) => json({ choices: [{ message: { content: text } }] });
const isGemini = (url: string) => url.includes("generativelanguage.googleapis.com");

// A fetch mock that answers per provider; each handler gets the call number for that provider.
function mockFetch(handlers: { gemini?: (n: number) => Response | Promise<Response>; groq?: (n: number) => Response | Promise<Response> }) {
  const n = { gemini: 0, groq: 0 };
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    const p = isGemini(url) ? "gemini" : "groq";
    const h = handlers[p];
    if (!h) throw new Error(`unexpected call to ${p}`);
    return h(++n[p]);
  });
}

describe("generate", () => {
  it("uses Gemini when it works and never calls Groq", async () => {
    const f = mockFetch({ gemini: () => gemini('{"a":1}') });
    const g = await generate(prompt, { env, fetch: f });
    expect(g).toEqual({ text: '{"a":1}', provider: "gemini", model: DEFAULT_MODELS.gemini });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("sends keys only in headers, never in the URL", async () => {
    const f = mockFetch({ gemini: () => json({}, 500), groq: () => groq("{}") });
    await generate(prompt, { env, fetch: f });
    for (const [url, init] of f.mock.calls) {
      expect(String(url)).not.toMatch(/g-key|q-key/);
      expect(JSON.stringify(init?.headers)).toMatch(/g-key|q-key/);
    }
  });

  it("falls back to Groq when Gemini returns an HTTP error", async () => {
    const f = mockFetch({ gemini: () => json({ error: "quota" }, 429), groq: () => groq('{"b":2}') });
    const log = vi.fn();
    const g = await generate(prompt, { env, fetch: f, log });
    expect(g.provider).toBe("groq");
    expect(g.model).toBe(DEFAULT_MODELS.groq);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("gemini HTTP 429"));
  });

  it("falls back to Groq when Gemini returns no text", async () => {
    const f = mockFetch({ gemini: () => json({ candidates: [] }), groq: () => groq("{}") });
    expect((await generate(prompt, { env, fetch: f })).provider).toBe("groq");
  });

  it("falls back to Groq when the Gemini call throws (network error)", async () => {
    const f = mockFetch({ gemini: () => Promise.reject(new TypeError("fetch failed")), groq: () => groq("{}") });
    expect((await generate(prompt, { env, fetch: f })).provider).toBe("groq");
  });

  it("falls back to Groq when Gemini times out", async () => {
    // Gemini never answers; the request rejects when the abort signal fires, like real fetch.
    const f = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      if (!isGemini(String(input))) return Promise.resolve(groq("{}"));
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)));
    });
    const g = await generate(prompt, { env, fetch: f, timeoutMs: 20 });
    expect(g.provider).toBe("groq");
  });

  it("skips Gemini without calling it when its key is missing", async () => {
    const f = mockFetch({ groq: () => groq("{}") });
    const g = await generate(prompt, { env: { GROQ_API_KEY: "q-key" }, fetch: f });
    expect(g.provider).toBe("groq");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("uses model overrides from env", async () => {
    const f = mockFetch({ gemini: () => gemini("{}") });
    const g = await generate(prompt, { env: { ...env, GEMINI_MODEL: "gemini-x" }, fetch: f });
    expect(g.model).toBe("gemini-x");
    expect(String(f.mock.calls[0][0])).toContain("/models/gemini-x:generateContent");
  });

  it("throws LlmError when both providers fail", async () => {
    const f = mockFetch({ gemini: () => json({}, 500), groq: () => json({}, 503) });
    await expect(generate(prompt, { env, fetch: f })).rejects.toThrow(LlmError);
    await expect(generate(prompt, { env, fetch: f })).rejects.toThrow(/gemini HTTP 500.*groq HTTP 503/);
  });

  it("throws LlmError with no keys at all, without any request", async () => {
    const f = mockFetch({});
    await expect(generate(prompt, { env: {}, fetch: f })).rejects.toThrow(/no API key/);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("generateJson", () => {
  const schema = z.object({ text: z.string().max(10) });

  it("returns validated data", async () => {
    const f = mockFetch({ gemini: () => gemini('{"text":"ok"}') });
    expect(await generateJson(prompt, schema, { env, fetch: f })).toEqual({ data: { text: "ok" }, provider: "gemini", model: DEFAULT_MODELS.gemini });
  });

  it("retries once after invalid JSON and succeeds", async () => {
    const f = mockFetch({ gemini: (n) => gemini(n === 1 ? "not json" : '{"text":"ok"}') });
    expect((await generateJson(prompt, schema, { env, fetch: f })).data.text).toBe("ok");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("retries once after output that fails the schema, then throws", async () => {
    const f = mockFetch({ gemini: () => gemini('{"text":"far too long for the schema"}') });
    const log = vi.fn();
    await expect(generateJson(prompt, schema, { env, fetch: f, log })).rejects.toThrow(/failed validation/);
    expect(f).toHaveBeenCalledTimes(2); // one try + one retry, no more
    expect(log).toHaveBeenCalledTimes(2);
  });

  it("uses Groq output when Gemini is down", async () => {
    const f = mockFetch({ gemini: () => json({}, 500), groq: () => groq('{"text":"groq"}') });
    expect(await generateJson(prompt, schema, { env, fetch: f })).toMatchObject({ data: { text: "groq" }, provider: "groq" });
  });
});

describe("parseJson", () => {
  it("accepts plain and fenced JSON", () => {
    expect(parseJson('{"a":1}')).toEqual({ a: 1 });
    expect(parseJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
});
