import { events as allEvents, medalStart, sports, type Event, type Medal } from "./schema";
import { REPLAY_END, REPLAY_START, formatIST, toMs, viewAt } from "./replay";
import { medalTableAt } from "./medals";

export const AWAY_OPTIONS = [
  { id: "1h", label: "Away 1h", hours: 1 },
  { id: "3h", label: "Away 3h", hours: 3 },
  { id: "6h", label: "Away 6h", hours: 6 },
  { id: "morning", label: "Since morning", hours: null },
] as const;
export type AwayOption = (typeof AWAY_OPTIONS)[number]["id"];

export const STEP_MS = 30 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

// Every 30-minute step of the replay, 05:00 … 19:00.
export function steps(): number[] {
  const out: number[] = [];
  for (let s = REPLAY_START; s <= REPLAY_END; s += STEP_MS) out.push(s);
  return out;
}

// The step at or before t. Always rounded down: rounding up would show results from the future.
export function stepAt(t: number): number {
  const c = Math.min(REPLAY_END, Math.max(REPLAY_START, t));
  return REPLAY_START + Math.floor((c - REPLAY_START) / STEP_MS) * STEP_MS;
}

export type Bucket = { key: string; from: number; to: number };

// Maps (t, option) to its precomputed key and the window (from, to] that summary covers.
export function bucketFor(t: number, option: AwayOption): Bucket {
  const to = stepAt(t);
  const hours = AWAY_OPTIONS.find((o) => o.id === option)!.hours;
  const from = hours === null ? REPLAY_START : Math.max(REPLAY_START, to - hours * HOUR);
  return { key: `${option}@${formatIST(to)}`, from, to };
}

export type CatchUpContext = {
  window: { from: string; to: string };
  results: { sport: string; event: string; athletes: string[]; outcome: string; summary?: string; endedAt: string }[];
  updates: { sport: string; event: string; at: string; summary: string }[];
  started: { sport: string; event: string; at: string }[];
  india: { gold: number; silver: number; bronze: number; rank: number; rankBefore: number };
  delta: { gold: number; silver: number; bronze: number };
};

// What happened for India in (from, to], built only from what is known at `to`.
export function catchUpContext(from: number, to: number, events: Event[] = allEvents, start: Medal[] = medalStart): CatchUpContext {
  const inWindow = (ms: number) => ms > from && ms <= to;
  const india = events.filter((e) => e.indiaAthletes.length > 0).map((e) => viewAt(e, to));
  const hhmm = (iso: string) => formatIST(toMs(iso));
  const sport = (id: string) => sports.find((s) => s.id === id)?.name ?? id;

  const results = india
    .filter((v) => v.status === "done" && inWindow(toMs(v.endIST)))
    .sort((a, b) => toMs(a.endIST) - toMs(b.endIST))
    .map((v) => ({ sport: sport(v.sport), event: v.name, athletes: v.indiaAthletes, outcome: v.indiaOutcome!, summary: v.resultSummary, endedAt: hhmm(v.endIST) }));
  const live = india.filter((v) => v.status === "live");
  const updates = live
    .flatMap((v) => v.snapshots.filter((s) => inWindow(toMs(s.atIST))).map((s) => ({ sport: sport(v.sport), event: v.name, at: hhmm(s.atIST), summary: s.summary, ms: toMs(s.atIST) })))
    .sort((a, b) => a.ms - b.ms)
    .map(({ sport, event, at, summary }) => ({ sport, event, at, summary }));
  const started = live
    .filter((v) => inWindow(toMs(v.startIST)))
    .sort((a, b) => toMs(a.startIST) - toMs(b.startIST))
    .map((v) => ({ sport: sport(v.sport), event: v.name, at: hhmm(v.startIST) }));

  const rowAt = (t: number) => medalTableAt(t, start, events).find((r) => r.code === "IND")!;
  const a = rowAt(from);
  const b = rowAt(to);
  return {
    window: { from: formatIST(from), to: formatIST(to) },
    results,
    updates,
    started,
    india: { gold: b.gold, silver: b.silver, bronze: b.bronze, rank: b.rank, rankBefore: a.rank },
    delta: { gold: b.gold - a.gold, silver: b.silver - a.silver, bronze: b.bronze - a.bronze },
  };
}

export const hasNews = (c: CatchUpContext) => c.results.length + c.updates.length + c.started.length > 0;

// "+2 G, +1 B", or "No new medals". Computed in code so it always matches the medal table.
export function deltaLine(d: CatchUpContext["delta"]): string {
  const parts = [
    d.gold && `+${d.gold} G`,
    d.silver && `+${d.silver} S`,
    d.bronze && `+${d.bronze} B`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "No new medals";
}

const OUTCOME_WORD = { gold: "🥇 Gold", silver: "🥈 Silver", bronze: "🥉 Bronze", none: "No medal" } as Record<string, string>;

// Plain bullets from the data, used when no AI summary exists (and for empty windows).
export function fallbackBullets(c: CatchUpContext): string[] {
  if (!hasNews(c)) return ["Nothing new for India in this window."];
  const lines = [
    ...c.results.map((r) => `${OUTCOME_WORD[r.outcome]}: ${r.sport}, ${r.event}`),
    ...c.started.map((s) => `${s.sport}, ${s.event}: started at ${s.at}`),
    ...c.updates.map((u) => `${u.event}, ${u.at}: ${u.summary}`),
  ];
  return lines.length > 5 ? [...lines.slice(0, 4), `…and ${lines.length - 4} more updates`] : lines;
}
