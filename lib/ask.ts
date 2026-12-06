import { z } from "zod";
import { events as allEvents, games, medalStart, sports, type Event, type Medal } from "./schema";
import { REPLAY_END, REPLAY_START, eventsAt, formatIST, toMs, type EventView } from "./replay";
import { medalTableAt } from "./medals";
import { indiaFeed } from "./feed";

// F7 Ask box: request shape, grounding context and suggested questions.
// Pure and client-safe; the server-only part is lib/askHandler.ts.

export const MAX_QUESTION = 200;

export const AskRequest = z.object({
  question: z.string().trim().min(1).max(MAX_QUESTION),
  t: z.number().int().min(REPLAY_START).max(REPLAY_END),
});
export type AskRequest = z.infer<typeof AskRequest>;

export const AskOut = z.object({ answer: z.string().min(1).max(700) });

export const MESSAGES = {
  failed: "Sorry, I couldn't get an answer right now. Try one of these:",
  rateLimited: "You're asking quickly! Wait a minute, then try again. Meanwhile:",
  invalid: `Please ask a question of up to ${MAX_QUESTION} characters. For example:`,
} as const;

export type AskResponse = { ok: true; answer: string; asOf: string } | { ok: false; message: string; suggestions: string[] };

// Everything the model may know at replay time t. Built only from eventsAt(t) and medalTableAt(t),
// so an event that hasn't ended carries no result, no end time and no later updates.
export function askContext(t: number, events: Event[] = allEvents, start: Medal[] = medalStart) {
  const country = new Map(start.map((m) => [m.code, m.country]));
  const name = (code: string) => `${country.get(code) ?? code} (${code})`;
  const sport = (id: string) => sports.find((s) => s.id === id)?.name ?? id;
  const hhmm = (iso: string) => formatIST(toMs(iso));

  const slim = (v: EventView) => {
    const india = v.indiaAthletes.length > 0;
    return {
      sport: sport(v.sport),
      event: v.name,
      status: v.status,
      // Non-India events are recorded only at their medal time, so their start would reveal the end.
      ...(india && { indiaAthletes: v.indiaAthletes, startsIST: hhmm(v.startIST) }),
      ...(india && v.venue && { venue: `${v.venue.name}, ${v.venue.city}` }),
      ...(india && v.snapshots.length > 0 && { updates: v.snapshots.map((s) => ({ atIST: hhmm(s.atIST), summary: s.summary })) }),
      ...(v.status === "done" && {
        endedIST: hhmm(v.endIST),
        ...(v.result && { result: { gold: name(v.result.gold), silver: name(v.result.silver), bronze: v.result.bronze.map(name) } }),
        ...(india && { indiaOutcome: v.indiaOutcome, resultSummary: v.resultSummary }),
        ...(v.playerOfMatch && { playerOfMatch: v.playerOfMatch.name }),
      }),
    };
  };

  return {
    now: `${formatIST(t)} IST on 3 Oct 2026, the last competition day for India at the ${games.name}`,
    medalTable: medalTableAt(t, start, events).map((r) => ({ rank: r.rank, country: r.country, code: r.code, gold: r.gold, silver: r.silver, bronze: r.bronze, total: r.total })),
    events: eventsAt(t, events).map(slim),
  };
}
export type AskContext = ReturnType<typeof askContext>;

// Three questions the data can answer at time t, shown when Ask can't answer.
export function suggestedQuestions(t: number, events: Event[] = allEvents): string[] {
  const feed = indiaFeed(t, events);
  const live = feed.live.find((v) => v.featured) ?? feed.live[0];
  return [
    t > REPLAY_START ? "How many medals has India won today so far?" : "What is India's medal tally right now?",
    live ? `How is India doing in the ${live.name}?` : feed.next[0] ? "What is India's next event?" : "Which India events won gold today?",
    "Can India still finish 4th in the medal table?",
  ];
}
