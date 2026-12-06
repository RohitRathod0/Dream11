import type { z } from "zod";

// Server-only LLM client: Gemini first, Groq as fallback. Keys come only from env vars and are
// sent in request headers, never in URLs. Never import this file from a client component.

export type Prompt = { system: string; user: string };
export type Provider = "gemini" | "groq";
export type Generation = { text: string; provider: Provider; model: string };

export type LlmOptions = {
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeoutMs?: number; // per provider call
  log?: (msg: string) => void;
};

export const DEFAULT_MODELS = { gemini: "gemini-3.8-flash", groq: "openai/gpt-oss-120b" } as const;
const DEFAULT_TIMEOUT_MS = 20_000;

export class LlmError extends Error {}

async function callGemini(prompt: Prompt, key: string, model: string, o: Required<Pick<LlmOptions, "fetch" | "timeoutMs">>) {
  const res = await o.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: prompt.system }] },
      contents: [{ role: "user", parts: [{ text: prompt.user }] }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
    signal: AbortSignal.timeout(o.timeoutMs),
  });
  if (!res.ok) throw new LlmError(`gemini HTTP ${res.status}`);
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!text) throw new LlmError("gemini returned no text");
  return text;
}

async function callGroq(prompt: Prompt, key: string, model: string, o: Required<Pick<LlmOptions, "fetch" | "timeoutMs">>) {
  const res = await o.fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
    }),
    signal: AbortSignal.timeout(o.timeoutMs),
  });
  if (!res.ok) throw new LlmError(`groq HTTP ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new LlmError("groq returned no text");
  return text;
}

// One completion: Gemini, then Groq if Gemini has no key or fails. Throws LlmError if both fail.
export async function generate(prompt: Prompt, opts: LlmOptions = {}): Promise<Generation> {
  const env = opts.env ?? process.env;
  const o = { fetch: opts.fetch ?? fetch, timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS };
  const log = opts.log ?? (() => {});
  const providers = [
    { provider: "gemini" as const, key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL || DEFAULT_MODELS.gemini, call: callGemini },
    { provider: "groq" as const, key: env.GROQ_API_KEY, model: env.GROQ_MODEL || DEFAULT_MODELS.groq, call: callGroq },
  ];
  const failures: string[] = [];
  for (const p of providers) {
    if (!p.key) {
      failures.push(`${p.provider}: no API key`);
      continue;
    }
    try {
      return { text: await p.call(prompt, p.key, p.model, o), provider: p.provider, model: p.model };
    } catch (err) {
      // Log only the error message: it never contains the key.
      const msg = err instanceof Error ? err.message : String(err);
      failures.push(`${p.provider}: ${msg}`);
      log(`llm: ${p.provider} failed (${msg})`);
    }
  }
  throw new LlmError(`all providers failed: ${failures.join("; ")}`);
}

// Parse a model reply as JSON, tolerating a ```json fence.
export function parseJson(text: string): unknown {
  const m = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return JSON.parse(m ? m[1] : text);
}

// A completion validated against a Zod schema. Invalid output is retried once, then throws.
export async function generateJson<T>(prompt: Prompt, schema: z.ZodType<T>, opts: LlmOptions = {}): Promise<{ data: T } & Omit<Generation, "text">> {
  const log = opts.log ?? (() => {});
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const g = await generate(prompt, opts);
    let parsed: unknown;
    try {
      parsed = parseJson(g.text);
    } catch {
      lastError = `${g.provider} returned invalid JSON`;
      log(`llm: ${lastError} (attempt ${attempt})`);
      continue;
    }
    const r = schema.safeParse(parsed);
    if (r.success) return { data: r.data, provider: g.provider, model: g.model };
    lastError = `${g.provider} output failed validation: ${r.error.issues.map((i) => i.message).join(", ")}`;
    log(`llm: ${lastError} (attempt ${attempt})`);
  }
  throw new LlmError(lastError);
}
