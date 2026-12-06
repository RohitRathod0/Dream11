import { z } from "zod";
import { events as allEvents, games, medalStart, sports, type Event, type Medal } from "./schema";
import { REPLAY_END, REPLAY_START, eventsAt, formatIST, toMs, type EventView } from "./replay";
import { medalTableAt } from "./medals";
import { indiaFeed } from "./feed";

// F7 Ask box: request shape, grounding context and suggested questions.
// Pure and client-safe; the server-only part is lib/askHandler.ts.

export const MAX_QUESTION = 200;

const indiaEventIds = new Set(allEvents.filter((e) => e.indiaAthletes.length > 0).map((e) => e.id));

export const AskRequest = z.object({
  question: z.string().trim().min(1).max(MAX_QUESTION),
  t: z.number().int().min(REPLAY_START).max(REPLAY_END),
  // Optional: the India event the fan asked from (its details sheet), so "who won?" means that one.
  eventId: z
    .string()
    .refine((id) => indiaEventIds.has(id), "unknown event")
    .optional(),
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

// "the golf men's individual stroke play", "the men's cricket final: India vs Pakistan":
// the event's name, with its sport in front when the name doesn't already say it.
export function eventLabel(e: Pick<Event, "sport" | "name">): string {
  const sport = sports.find((s) => s.id === e.sport)?.name ?? e.sport;
  const name = e.name.charAt(0).toLowerCase() + e.name.slice(1);
  return name.toLowerCase().includes(sport.toLowerCase()) ? `the ${name}` : `the ${sport.toLowerCase()} ${name}`;
}

// Three questions about one India event, fitting what is known about it at time t.
export function eventQuestions(eventId: string, t: number, events: Event[] = allEvents): string[] {
  const e = events.find((x) => x.id === eventId);
  if (!e) return suggestedQuestions(t, events);
  const label = eventLabel(e);
  const v = eventsAt(t, [e])[0];
  if (v.status === "upcoming") return [`When does ${label} start?`, `Who is competing for India in ${label}?`, `Where is ${label} being held?`];
  if (v.status === "live" && v.snapshots.length === 0)
    // No in-progress updates for this event in the data: only ask what the data can answer.
    return [`Who is competing for India in ${label}?`, `Where is ${label} being held?`, `How many medals has India won today so far?`];
  if (v.status === "live") return [`How is India doing in ${label}?`, `What does India need to win a medal in ${label}?`, `Where is ${label} being held?`];
  return [
    `How did India do in ${label}?`,
    `Who won the medals in ${label}?`,
    v.playerOfMatch ? `Who was Player of the Match in ${label}?` : `How many medals has India won today so far?`,
  ];
}
