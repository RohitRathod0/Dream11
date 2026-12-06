import type { z } from "zod";
import { CatchUpOut, RulesOut, WhatsNeededOut, sports, type Event } from "./schema";
import { formatIST, toMs, viewAt } from "./replay";
import type { CatchUpContext } from "./catchup";
import type { Prompt } from "./llm";

// All LLM prompts. Each one passes only its own JSON slice and asks for JSON back.
// `input` is the slice itself, so the precompute script can tell when an entry is stale.

export type Task<T> = { prompt: Prompt; schema: z.ZodType<T>; input: unknown };

const BASE = [
  "You write short, plain-English updates for Indian sports fans reading on a phone.",
  "Use ONLY the facts in the JSON data in the user message. Never add names, scores, times, records, rankings or results that are not in the data.",
  "If the data does not say something, leave it out. Do not guess what happens next.",
  "Reply with a single JSON object and nothing else.",
].join("\n");

const user = (instruction: string, format: string, data: unknown) =>
  `${instruction}\n\nReply in this JSON format: ${format}\n\nDATA:\n${JSON.stringify(data, null, 2)}`;

// F4. The event as it stood at snapshot i: snapshots up to i only, no result.
export function whatsNeededTask(event: Event, i: number): Task<z.infer<typeof WhatsNeededOut>> {
  const snap = event.snapshots[i];
  if (!snap) throw new Error(`${event.id} has no snapshot ${i}`);
  const view = viewAt(event, toMs(snap.atIST));
  const input = {
    event: view.name,
    sport: view.sport,
    isMedalEvent: view.isMedalEvent,
    indiaAthletes: view.indiaAthletes,
    timeIST: formatIST(toMs(snap.atIST)),
    updatesSoFar: view.snapshots.map((s) => ({ at: formatIST(toMs(s.atIST)), summary: s.summary })),
  };
  return {
    input,
    schema: WhatsNeededOut,
    prompt: {
      system: `${BASE}\nYou may use general knowledge of how this sport's competition format works (for example, that winning a semi-final guarantees at least silver), but nothing else from outside the data.`,
      user: user(
        "In at most 2 sentences, say where India stands right now (the last update) and what India needs to win or to medal. Do not reveal or predict the final result.",
        '{"text": "<at most 2 sentences>"}',
        input,
      ),
    },
  };
}

// F5. A catch-up window (see lib/catchup.ts). The medal delta line is added by code, not the model.
export function catchUpTask(ctx: CatchUpContext): Task<z.infer<typeof CatchUpOut>> {
  return {
    input: ctx,
    schema: CatchUpOut,
    prompt: {
      system: BASE,
      user: user(
        `A fan was away from ${ctx.window.from} to ${ctx.window.to} IST. Summarise what happened for India in that window in at most 5 short bullet lines (under 25 words each), most important first: medals, then finished events, then live updates and starts. Each bullet is a plain sentence without a leading dash or emoji. "india" is India's medal tally and rank at ${ctx.window.to}; "delta" is the medals won in the window.`,
        '{"bullets": ["<line>", "..."]}',
        ctx,
      ),
    },
  };
}

// F6. General rules of a sport; the only data passed is the sport and today's event names.
export function rulesTask(sportId: string, events: Event[]): Task<z.infer<typeof RulesOut>> {
  const sport = sports.find((s) => s.id === sportId);
  if (!sport) throw new Error(`unknown sport ${sportId}`);
  const input = { sport: sport.name, eventsToday: events.filter((e) => e.sport === sportId).map((e) => e.name) };
  return {
    input,
    schema: RulesOut,
    prompt: {
      system: [
        "You explain sports rules to casual Indian fans reading on a phone.",
        "Explain only the general rules and scoring of the sport as used at the Asian Games. Do not mention any athletes, teams, results or records.",
        "If a rule differs between the events listed, keep to what they share.",
        "Reply with a single JSON object and nothing else.",
      ].join("\n"),
      user: user(
        "Write a 30-second explainer: what wins, how scoring works, and one thing to watch for. At most 80 words in total, one or two sentences per field.",
        '{"wins": "<what wins>", "scoring": "<how scoring works>", "watch": "<one thing to watch for>"}',
        input,
      ),
    },
  };
}
