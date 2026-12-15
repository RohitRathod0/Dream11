"use client";

import { useEffect, useRef, useState } from "react";
import { MESSAGES } from "@/lib/ask";
import type { LiveCard, LiveResponse } from "@/lib/live/service";
import { LIVE_MAX_QUESTION, liveSuggestions, scoreText, type LiveAskResponse } from "@/lib/live/view";
import IndiaThisWeek from "./IndiaThisWeek";
import Sheet from "./Sheet";

const POLL_MS = 60_000; // the server caches the feed for 2 minutes, so this costs no extra quota
const CLIENT_TIMEOUT_MS = 15_000;

const timeIST = (ms: number) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
const startIST = (gmt: string | null) => {
  if (!gmt) return "";
  const ms = Date.parse(gmt.endsWith("Z") ? gmt : `${gmt}Z`);
  return Number.isNaN(ms) ? "" : new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms) + " IST";
};

type Feed = { kind: "loading" } | { kind: "ready"; data: LiveResponse } | { kind: "error" };

// Live mode: India's current cricket matches from the live feed, refreshed every minute while the
// tab is visible, with an AI "What's needed" line on live matches and a live Ask.
export default function LiveView() {
  const [feed, setFeed] = useState<Feed>({ kind: "loading" });
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/live", { cache: "no-store", signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS) });
        const data = (await r.json()) as LiveResponse;
        if (!cancelled) setFeed({ kind: "ready", data });
      } catch {
        if (!cancelled) setFeed((prev) => (prev.kind === "ready" ? prev : { kind: "error" }));
      }
    }
    void load();
    const id = setInterval(load, POLL_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  const data = feed.kind === "ready" ? feed.data : null;
  const matches = data?.matches ?? [];
  const groups = [
    { title: "LIVE NOW", live: true, items: matches.filter((m) => m.state === "live") },
    { title: "NEXT UP", live: false, items: matches.filter((m) => m.state === "upcoming") },
    { title: "RESULTS", live: false, items: matches.filter((m) => m.state === "done") },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-ink/95 px-5 pt-3 pb-3 backdrop-blur">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display text-xl font-extrabold tracking-wide whitespace-nowrap">
            TEAM INDIA <span className="text-saffron">LIVE</span>
          </p>
          <p className="text-xs text-muted">{data?.fetchedAt ? `Updated ${timeIST(data.fetchedAt)} IST` : "Cricket · live feed"}</p>
        </div>
      </header>

      <main className="mx-5 mt-5 space-y-7">
        {feed.kind === "loading" && <div className="h-28 animate-pulse rounded-2xl bg-panel" aria-label="Loading live matches" />}
        {feed.kind === "error" && <Notice text="Couldn't load live matches. Check your connection." />}
        {data?.error && <Notice text={data.error} />}
        {data && data.configured && matches.length === 0 && !data.error && <Notice text="India has no cricket matches in the live feed right now." />}

        {groups.map(
          (g) =>
            g.items.length > 0 && (
              <section key={g.title} aria-label={g.title}>
                <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold tracking-wide">
                  {g.live && <span className="h-2 w-2 rounded-full bg-live" aria-hidden="true" />}
                  {g.title}
                  <span className="text-muted">· {g.items.length}</span>
                </h2>
                <div className="space-y-2.5">
                  {g.items.map((m) => (
                    <MatchCard key={m.id} m={m} />
                  ))}
                </div>
              </section>
            ),
        )}

        <IndiaThisWeek />

        <p className="text-[11px] leading-relaxed text-muted">
          Live data: CricAPI (cricketdata.org), cached for 2 minutes. AI lines are generated only when a live score changes.
          {data?.hits.today != null && data.hits.limit != null && ` Feed quota today: ${data.hits.today}/${data.hits.limit}.`}
        </p>
      </main>

      <nav className="fixed bottom-0 left-1/2 z-30 flex w-full max-w-[430px] -translate-x-1/2 border-t border-line bg-ink/95 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur" aria-label="AI help">
        <button onClick={() => setAsking(true)} className="h-12 flex-1 rounded-2xl bg-saffron text-[15px] font-semibold text-ink">
          Ask about India&apos;s matches
        </button>
      </nav>

      {asking && <LiveAsk matches={matches} onClose={() => setAsking(false)} />}
    </>
  );
}

function Notice({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">{text}</p>;
}

function MatchCard({ m }: { m: LiveCard }) {
  const live = m.state === "live";
  return (
    <article className="overflow-hidden rounded-2xl bg-panel">
      <div className={`flex items-center justify-between gap-2 px-4 py-1.5 ${live ? "bg-saffron text-ink" : "border-b border-line text-muted"}`}>
        <p className="truncate text-[11px] font-bold tracking-widest uppercase">
          Cricket{m.format && ` · ${m.format}`}
        </p>
        {live && <span className="shrink-0 rounded-md bg-live px-2 py-0.5 text-[10px] font-bold text-white">LIVE</span>}
      </div>
      <div className="p-4">
        <h3 className="font-display text-xl leading-tight font-bold">{m.name}</h3>
        {m.score.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-sm">
            {m.score.map((s) => (
              <li key={s.inning} className="flex justify-between gap-3">
                <span className="truncate text-white/75">{s.inning}</span>
                <span className="font-display text-base font-bold tabular-nums">{scoreText(s)}</span>
              </li>
            ))}
          </ul>
        )}
        {m.status && <p className="mt-2 text-sm text-white/90">{m.status}</p>}
        {m.state === "upcoming" && startIST(m.startGMT) && <p className="mt-1 text-xs text-muted">Starts {startIST(m.startGMT)}</p>}
        {m.venue && <p className="mt-1 truncate text-xs text-muted">{m.venue}</p>}
        {m.insight && (
          <div className="mt-3 rounded-lg border border-[#FF9933]/25 bg-[#FF9933]/[0.06] p-2 text-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FF9933]">What&apos;s needed · AI</p>
            <p className="mt-0.5 text-white/85">{m.insight}</p>
          </div>
        )}
      </div>
    </article>
  );
}

type AskState = { kind: "idle" } | { kind: "loading" } | { kind: "done"; res: LiveAskResponse };

function LiveAsk({ matches, onClose }: { matches: LiveCard[]; onClose: () => void }) {
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<AskState>({ kind: "idle" });
  const inFlight = useRef<AbortController | null>(null);

  async function ask(q: string) {
    const text = q.trim();
    if (!text || state.kind === "loading") return;
    setQuestion(text);
    setState({ kind: "loading" });
    const ctrl = new AbortController();
    inFlight.current = ctrl;
    const timer = setTimeout(() => ctrl.abort(), CLIENT_TIMEOUT_MS);
    let res: LiveAskResponse;
    try {
      const r = await fetch("/api/live/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: text }), signal: ctrl.signal });
      res = (await r.json()) as LiveAskResponse;
      if (typeof res?.ok !== "boolean") throw new Error("bad response");
    } catch {
      res = { ok: false, message: MESSAGES.failed, suggestions: liveSuggestions(matches) };
    } finally {
      clearTimeout(timer);
    }
    if (inFlight.current === ctrl) setState({ kind: "done", res });
  }

  const suggestions = state.kind === "done" && !state.res.ok ? state.res.suggestions : liveSuggestions(matches);

  return (
    <Sheet title="Ask about India's matches" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex gap-2"
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={LIVE_MAX_QUESTION}
          placeholder="e.g. What does India need to win?"
          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm placeholder:text-white/40"
          aria-label="Your question"
          autoFocus
        />
        <button type="submit" disabled={!question.trim() || state.kind === "loading"} className="rounded-lg bg-[#FF9933] px-3 py-2 text-sm font-semibold text-black disabled:opacity-40">
          Ask
        </button>
      </form>
      <div className="mt-3 min-h-16" aria-live="polite">
        {state.kind === "loading" && (
          <div className="space-y-2" aria-busy="true" aria-label="Getting an answer">
            <div className="h-3 w-11/12 animate-pulse rounded bg-white/10" />
            <div className="h-3 w-8/12 animate-pulse rounded bg-white/10" />
          </div>
        )}
        {state.kind === "done" && state.res.ok && (
          <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3 text-sm">
            <p className="text-white/90">{state.res.answer}</p>
            <p className="mt-2 text-[11px] text-white/40">AI answer from the live feed as of {state.res.asOf} IST.</p>
          </div>
        )}
        {state.kind === "done" && !state.res.ok && <p className="text-sm text-white/80">{state.res.message}</p>}
      </div>
      <div className="mt-3 flex flex-col items-start gap-2" aria-label="Suggested questions">
        {suggestions.map((s) => (
          <button key={s} onClick={() => void ask(s)} disabled={state.kind === "loading"} className="rounded-full border border-white/15 px-3 py-1 text-left text-xs text-white/75 hover:border-[#FF9933]/60 disabled:opacity-40">
            {s}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
