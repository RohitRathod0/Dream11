import { generateJson, type LlmOptions } from "../llm";
import { FeedError, fetchIndiaMatches, type Hits, type LiveMatch } from "./cricapi";
import { liveInsightTask } from "./prompts";

// Server-only Live mode state: one cached feed shared by every visitor, plus a cached AI line per
// live match. The feed is fetched at most once per ttlMs, so the CricAPI daily quota is spent per
// server, not per visitor. An AI line is generated once per change in a match's score or status,
// not per request. A score never waits on, or depends on, the AI.

export type LiveCard = LiveMatch & { insight: string | null };
export type LiveResponse = {
  configured: boolean; // false when CRICAPI_KEY is not set
  matches: LiveCard[];
  fetchedAt: number | null; // ms epoch of the last good feed
  stale: boolean; // true when the last fetch failed and older data is shown
  error: string | null; // safe for the browser: never the raw error
  hits: Hits;
};

export const LIVE_MESSAGES = {
  notConfigured: "Live feed isn't set up on this server yet.",
  unavailable: "Couldn't reach the live cricket feed. Showing the last update.",
  noData: "Couldn't reach the live cricket feed. Try again in a minute.",
} as const;

type Deps = {
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch; // CricAPI fetch
  llm?: LlmOptions;
  ttlMs?: number;
  insightTimeoutMs?: number;
  now?: () => number;
  log?: (msg: string) => void;
};

// What an AI line depends on. A new ball, wicket or status text means a new line.
export const signature = (m: LiveMatch) => `${m.id}|${m.status}|${m.score.map((s) => `${s.inning}:${s.runs}/${s.wickets}@${s.overs}`).join(",")}`;

export function createLiveService({ env = process.env, fetch: feedFetch, llm = {}, ttlMs = 120_000, insightTimeoutMs = 8_000, now = Date.now, log = console.error }: Deps = {}) {
  let last: { matches: LiveMatch[]; hits: Hits; at: number } | null = null;
  let lastTryAt = 0;
  let lastFailed = false;
  let inFlight: Promise<void> | null = null;
  const insights = new Map<string, string>(); // signature → text
  const pending = new Map<string, Promise<void>>();

  async function refresh(key: string) {
    lastTryAt = now();
    try {
      const r = await fetchIndiaMatches({ key, fetch: feedFetch });
      last = { ...r, at: now() };
      lastFailed = false;
    } catch (err) {
      lastFailed = true;
      log(`live: ${err instanceof FeedError ? err.message : "feed error"}`);
    }
  }

  // Generates missing AI lines for live matches, in parallel, each bounded by a timeout.
  async function fillInsights(matches: LiveMatch[]) {
    const live = matches.filter((m) => m.state === "live");
    await Promise.allSettled(
      live.map((m) => {
        const sig = signature(m);
        if (insights.has(sig)) return Promise.resolve();
        let p = pending.get(sig);
        if (!p) {
          const task = liveInsightTask(m);
          p = generateJson(task.prompt, task.schema, { timeoutMs: insightTimeoutMs, log, ...llm })
            .then((g) => {
              for (const k of insights.keys()) if (k.startsWith(`${m.id}|`)) insights.delete(k); // keep one line per match
              insights.set(sig, g.data.text);
            })
            .catch((err) => log(`live insight: ${err instanceof Error ? err.message : String(err)}`))
            .finally(() => pending.delete(sig));
          pending.set(sig, p);
        }
        return p;
      }),
    );
  }

  // Latest India matches with no AI work: used by Ask, so a question never triggers AI lines.
  async function matches(): Promise<{ matches: LiveMatch[]; at: number | null; stale: boolean; configured: boolean }> {
    const key = env.CRICAPI_KEY;
    if (!key) return { matches: [], at: null, stale: false, configured: false };
    if (now() - lastTryAt >= ttlMs) {
      inFlight ??= refresh(key).finally(() => (inFlight = null));
    }
    if (inFlight) await inFlight;
    return { matches: last?.matches ?? [], at: last?.at ?? null, stale: lastFailed && last !== null, configured: true };
  }

  async function get(): Promise<LiveResponse> {
    const m = await matches();
    if (!m.configured) return { configured: false, matches: [], fetchedAt: null, stale: false, error: LIVE_MESSAGES.notConfigured, hits: { today: null, limit: null } };
    await fillInsights(m.matches);
    const error = !lastFailed ? null : last ? LIVE_MESSAGES.unavailable : LIVE_MESSAGES.noData;
    return {
      configured: true,
      matches: m.matches.map((x) => ({ ...x, insight: x.state === "live" ? (insights.get(signature(x)) ?? null) : null })),
      fetchedAt: m.at,
      stale: m.stale,
      error,
      hits: last?.hits ?? { today: null, limit: null },
    };
  }

  return { get, matches };
}

export type LiveService = ReturnType<typeof createLiveService>;
