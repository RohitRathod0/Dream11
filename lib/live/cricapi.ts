import { z } from "zod";

// Server-only CricAPI (cricketdata.org) client for Live mode. The key comes only from
// CRICAPI_KEY and goes in the query string, as CricAPI requires; it is never logged or sent to
// the browser. Never import this file from a client component.

export const CRICAPI_URL = "https://api.cricapi.com/v1/currentMatches";
const PAGE_SIZE = 25; // CricAPI's fixed page size
const MAX_PAGES = 2; // each page costs one hit of the daily quota

// Only the fields Live mode uses. Everything else in the feed is ignored, and optional fields
// stay optional so a sparse match never fails the whole list.
const RawScore = z.object({
  inning: z.string().optional(),
  r: z.number().optional(),
  w: z.number().optional(),
  o: z.number().optional(),
});
const RawMatch = z.object({
  id: z.string(),
  name: z.string(),
  matchType: z.string().optional(),
  status: z.string().optional(),
  venue: z.string().optional(),
  dateTimeGMT: z.string().optional(),
  teams: z.array(z.string()).default([]),
  score: z.array(RawScore).optional(),
  matchStarted: z.boolean().optional(),
  matchEnded: z.boolean().optional(),
});
const RawResponse = z.object({
  status: z.string(),
  reason: z.string().optional(),
  data: z.array(z.unknown()).optional(),
  info: z.object({ hitsToday: z.number().optional(), hitsLimit: z.number().optional(), totalRows: z.number().optional() }).optional(),
});

export type MatchState = "live" | "upcoming" | "done";
export type LiveScore = { inning: string; runs: number; wickets: number; overs: number };
export type LiveMatch = {
  id: string;
  name: string;
  format: string;
  teams: string[];
  state: MatchState;
  status: string;
  venue: string;
  startGMT: string | null;
  score: LiveScore[];
};
export type Hits = { today: number | null; limit: number | null };

export class FeedError extends Error {}

// "India", "India Women", "India A", "India Under-19"; not "Indian Oil" or "West Indies".
export const isIndiaTeam = (team: string) => /^india(\s|$)/i.test(team.trim());
export const isIndiaMatch = (m: Pick<LiveMatch, "teams">) => m.teams.some(isIndiaTeam);

export function matchState(m: { matchStarted?: boolean; matchEnded?: boolean }): MatchState {
  if (m.matchEnded) return "done";
  if (m.matchStarted) return "live";
  return "upcoming";
}

export function normalize(raw: z.infer<typeof RawMatch>): LiveMatch {
  return {
    id: raw.id,
    name: raw.name,
    format: (raw.matchType ?? "").toUpperCase(),
    teams: raw.teams,
    state: matchState(raw),
    status: raw.status ?? "",
    venue: raw.venue ?? "",
    startGMT: raw.dateTimeGMT ?? null,
    score: (raw.score ?? []).map((s) => ({ inning: s.inning ?? "", runs: s.r ?? 0, wickets: s.w ?? 0, overs: s.o ?? 0 })),
  };
}

// Live first, then upcoming (soonest first), then finished (most recent first).
const ORDER: Record<MatchState, number> = { live: 0, upcoming: 1, done: 2 };
const startMs = (m: LiveMatch) => (m.startGMT ? Date.parse(m.startGMT.endsWith("Z") ? m.startGMT : `${m.startGMT}Z`) : 0) || 0;
export function sortMatches(ms: LiveMatch[]): LiveMatch[] {
  return [...ms].sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.state === "done" ? startMs(b) - startMs(a) : startMs(a) - startMs(b)));
}

type FetchOpts = { key: string; fetch?: typeof fetch; timeoutMs?: number };

// India's current matches. Reads up to MAX_PAGES pages; throws FeedError on any failure.
export async function fetchIndiaMatches({ key, fetch: f = fetch, timeoutMs = 8_000 }: FetchOpts): Promise<{ matches: LiveMatch[]; hits: Hits }> {
  const all: LiveMatch[] = [];
  let hits: Hits = { today: null, limit: null };
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = `${CRICAPI_URL}?apikey=${encodeURIComponent(key)}&offset=${page * PAGE_SIZE}`;
    let res: Response;
    try {
      res = await f(url, { signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
    } catch (err) {
      throw new FeedError(`cricapi request failed: ${err instanceof Error ? err.name : "error"}`);
    }
    const body = RawResponse.safeParse(await res.json().catch(() => null));
    if (!body.success) throw new FeedError(`cricapi HTTP ${res.status}: unexpected response`);
    if (body.data.status !== "success") throw new FeedError(`cricapi: ${body.data.reason ?? "failure"}`);

    for (const item of body.data.data ?? []) {
      const m = RawMatch.safeParse(item);
      if (m.success) all.push(normalize(m.data));
    }
    hits = { today: body.data.info?.hitsToday ?? null, limit: body.data.info?.hitsLimit ?? null };
    const total = body.data.info?.totalRows ?? 0;
    if ((page + 1) * PAGE_SIZE >= total) break;
  }
  return { matches: sortMatches(all.filter(isIndiaMatch)), hits };
}
