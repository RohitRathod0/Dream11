import { describe, expect, it, vi, type Mock } from "vitest";
import { fetchIndiaMatches, isIndiaTeam, matchState, sortMatches, normalize, FeedError } from "../lib/live/cricapi";
import { createLiveService, LIVE_MESSAGES } from "../lib/live/service";
import { createLiveAskHandler } from "../lib/live/askHandler";
import { createRateLimiter } from "../lib/ratelimit";
import { liveSuggestions } from "../lib/live/view";

// A CricAPI currentMatches page. Field names follow the CricAPI v1 docs.
const match = (over: Record<string, unknown> = {}) => ({
  id: "m1",
  name: "India vs Australia, 2nd ODI",
  matchType: "odi",
  status: "India need 45 runs in 30 balls",
  venue: "Wankhede Stadium, Mumbai",
  dateTimeGMT: "2026-12-15T08:30:00",
  teams: ["India", "Australia"],
  score: [
    { r: 280, w: 7, o: 50, inning: "Australia Inning 1" },
    { r: 236, w: 4, o: 45, inning: "India Inning 1" },
  ],
  matchStarted: true,
  matchEnded: false,
  ...over,
});
const page = (data: unknown[], info: Record<string, number> = { hitsToday: 3, hitsLimit: 100, totalRows: data.length }) =>
  new Response(JSON.stringify({ apikey: "k", status: "success", data, info }), { status: 200 });
const gemini = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });

const others = [
  match({ id: "x1", name: "Australia vs England", teams: ["Australia", "England"] }),
  match({ id: "x2", name: "West Indies vs Pakistan", teams: ["West Indies", "Pakistan"] }),
];

describe("cricapi", () => {
  it("keeps only India teams, including women, A and U19 sides", () => {
    for (const t of ["India", "India Women", "India A", "India Under-19", " india "]) expect(isIndiaTeam(t)).toBe(true);
    for (const t of ["West Indies", "Indian Oil", "Indiana"]) expect(isIndiaTeam(t)).toBe(false);
  });

  it("maps started/ended flags to a state", () => {
    expect(matchState({ matchStarted: true, matchEnded: false })).toBe("live");
    expect(matchState({ matchStarted: true, matchEnded: true })).toBe("done");
    expect(matchState({})).toBe("upcoming");
  });

  it("normalizes a sparse match without failing", () => {
    const m = normalize({ id: "a", name: "India vs Nepal", teams: ["India", "Nepal"] });
    expect(m).toMatchObject({ state: "upcoming", status: "", score: [], startGMT: null, format: "" });
  });

  it("sorts live, then upcoming soonest first, then results latest first", () => {
    const n = (id: string, state: object, dateTimeGMT: string) => normalize({ id, name: id, teams: ["India", "X"], dateTimeGMT, ...state });
    const sorted = sortMatches([
      n("doneOld", { matchStarted: true, matchEnded: true }, "2026-12-10T08:00:00"),
      n("later", {}, "2026-12-20T08:00:00"),
      n("doneNew", { matchStarted: true, matchEnded: true }, "2026-12-12T08:00:00"),
      n("live", { matchStarted: true }, "2026-12-15T08:00:00"),
      n("soon", {}, "2026-12-16T08:00:00"),
    ]);
    expect(sorted.map((m) => m.id)).toEqual(["live", "soon", "later", "doneNew", "doneOld"]);
  });

  it("fetches India matches and the quota, with the key only in the request URL", async () => {
    const f = vi.fn<typeof fetch>(async () => page([match(), ...others]));
    const r = await fetchIndiaMatches({ key: "secret-key", fetch: f });
    expect(r.matches.map((m) => m.id)).toEqual(["m1"]);
    expect(r.matches[0].score[1]).toEqual({ inning: "India Inning 1", runs: 236, wickets: 4, overs: 45 });
    expect(r.hits).toEqual({ today: 3, limit: 100 });
    expect(String(f.mock.calls[0][0])).toContain("apikey=secret-key&offset=0");
  });

  it("reads a second page only when there are more rows, and never more than two", async () => {
    const f = vi.fn<typeof fetch>(async () => page(others, { hitsToday: 1, hitsLimit: 100, totalRows: 80 }));
    await fetchIndiaMatches({ key: "k", fetch: f });
    expect(f).toHaveBeenCalledTimes(2);
    expect(String(f.mock.calls[1][0])).toContain("offset=25");
  });

  it("throws FeedError on a failure response, bad JSON or a network error", async () => {
    const fail = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ status: "failure", reason: "Invalid API Key" }), { status: 401 }));
    await expect(fetchIndiaMatches({ key: "k", fetch: fail })).rejects.toThrow("Invalid API Key");
    const junk = vi.fn<typeof fetch>(async () => new Response("<html>", { status: 502 }));
    await expect(fetchIndiaMatches({ key: "k", fetch: junk })).rejects.toBeInstanceOf(FeedError);
    const down = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(fetchIndiaMatches({ key: "k", fetch: down })).rejects.toBeInstanceOf(FeedError);
  });
});

function setupService(over: { feed?: Mock<typeof fetch>; llm?: Mock<typeof fetch>; key?: string | null } = {}) {
  let clock = 1_000_000;
  const feed = over.feed ?? vi.fn<typeof fetch>(async () => page([match()]));
  const llm = over.llm ?? vi.fn<typeof fetch>(async () => gemini('{"text":"India need 45 off 30 with six wickets left."}'));
  const env = { CRICAPI_KEY: over.key === null ? undefined : (over.key ?? "k") };
  const service = createLiveService({ env, fetch: feed, llm: { env: { GEMINI_API_KEY: "g" }, fetch: llm }, ttlMs: 120_000, now: () => clock, log: () => {} });
  return { service, feed, llm, tick: (ms: number) => (clock += ms) };
}

describe("live service", () => {
  it("without CRICAPI_KEY: not configured, and no feed or LLM call", async () => {
    const { service, feed, llm } = setupService({ key: null });
    const r = await service.get();
    expect(r).toMatchObject({ configured: false, matches: [], error: LIVE_MESSAGES.notConfigured });
    expect(feed).not.toHaveBeenCalled();
    expect(llm).not.toHaveBeenCalled();
  });

  it("caches the feed for ttlMs across requests", async () => {
    const { service, feed, tick } = setupService();
    await service.get();
    await service.get();
    tick(119_000);
    await service.get();
    expect(feed).toHaveBeenCalledTimes(1);
    tick(2_000);
    await service.get();
    expect(feed).toHaveBeenCalledTimes(2);
  });

  it("concurrent requests share one feed fetch", async () => {
    const { service, feed } = setupService();
    await Promise.all([service.get(), service.get(), service.get()]);
    expect(feed).toHaveBeenCalledTimes(1);
  });

  it("adds an AI line to live matches, generated once per score change", async () => {
    let status = "India need 45 runs in 30 balls";
    const feed = vi.fn<typeof fetch>(async () => page([match({ status }), match({ id: "m2", name: "India vs NZ", matchStarted: false })]));
    const { service, llm, tick } = setupService({ feed });
    const r = await service.get();
    expect(r.matches.find((m) => m.id === "m1")?.insight).toBe("India need 45 off 30 with six wickets left.");
    expect(r.matches.find((m) => m.id === "m2")?.insight).toBeNull(); // upcoming: no AI call
    tick(121_000);
    await service.get(); // same score: cached line
    expect(llm).toHaveBeenCalledTimes(1);
    status = "India need 40 runs in 24 balls";
    tick(121_000);
    await service.get(); // new score: one new line
    expect(llm).toHaveBeenCalledTimes(2);
  });

  it("the AI prompt holds only the match facts", async () => {
    const { service, llm } = setupService();
    await service.get();
    const sent = String(llm.mock.calls[0][1]?.body);
    expect(sent).toContain("India need 45 runs in 30 balls");
    expect(sent).toContain("236/4");
  });

  it("scores still show when the AI fails", async () => {
    const llm = vi.fn<typeof fetch>(async () => new Response("err", { status: 500 }));
    const { service } = setupService({ llm });
    const r = await service.get();
    expect(r.matches[0]).toMatchObject({ id: "m1", insight: null });
    expect(r.error).toBeNull();
  });

  it("on a feed failure after a good fetch: keeps the last data and marks it stale", async () => {
    let up = true;
    const feed = vi.fn<typeof fetch>(async () => (up ? page([match()]) : new Response("down", { status: 503 })));
    const { service, tick } = setupService({ feed });
    await service.get();
    up = false;
    tick(121_000);
    const r = await service.get();
    expect(r).toMatchObject({ stale: true, error: LIVE_MESSAGES.unavailable });
    expect(r.matches).toHaveLength(1);
  });

  it("on a feed failure with no earlier data: an error and no matches", async () => {
    const feed = vi.fn<typeof fetch>(async () => new Response("down", { status: 503 }));
    const { service } = setupService({ feed });
    const r = await service.get();
    expect(r).toMatchObject({ configured: true, matches: [], stale: false, error: LIVE_MESSAGES.noData });
  });
});

describe("POST /api/live/ask", () => {
  const post = (body: unknown) => new Request("http://localhost/api/live/ask", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" }, body: JSON.stringify(body) });

  function setupAsk(answer = '{"answer":"India need 45 off 30 balls."}') {
    const { service, feed } = setupService();
    const llm = vi.fn<typeof fetch>(async () => gemini(answer));
    const handler = createLiveAskHandler({ service, limiter: createRateLimiter({ limit: 2 }), llm: { env: { GEMINI_API_KEY: "g" }, fetch: llm }, log: () => {} });
    return { handler, llm, feed };
  }

  it("answers from the live matches, with the question passed as data", async () => {
    const { handler, llm } = setupAsk();
    const res = await handler(post({ question: "What does India need?" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, answer: "India need 45 off 30 balls." });
    const sent = String(llm.mock.calls[0][1]?.body);
    expect(sent).toContain("<question>What does India need?</question>");
    expect(sent).toContain("India vs Australia, 2nd ODI");
  });

  it("rejects an empty or too long question with suggestions", async () => {
    const { handler } = setupAsk();
    const res = await handler(post({ question: "x".repeat(201) }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.suggestions.length).toBeGreaterThan(0);
  });

  it("rate limits per IP", async () => {
    const { handler } = setupAsk();
    await handler(post({ question: "a" }));
    await handler(post({ question: "b" }));
    const res = await handler(post({ question: "c" }));
    expect(res.status).toBe(429);
  });

  it("a model failure gives a friendly message, never the raw error", async () => {
    const { handler } = setupAsk("not json at all");
    const res = await handler(post({ question: "Who is winning?" }));
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain("invalid JSON");
  });
});

describe("liveSuggestions", () => {
  it("suggests by match state, at most 3", () => {
    expect(liveSuggestions([])).toEqual(["Is India playing any cricket right now?"]);
    const s = liveSuggestions([
      { name: "India vs Australia", state: "live" },
      { name: "India vs NZ", state: "upcoming" },
      { name: "India vs SA", state: "done" },
    ]);
    expect(s).toHaveLength(3);
    expect(s[0]).toContain("India vs Australia");
  });
});
