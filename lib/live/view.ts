import type { LiveMatch, LiveScore } from "./cricapi";

// Pure, client-safe helpers for Live mode (no server imports).

export const LIVE_MAX_QUESTION = 200;

export const scoreText = (s: LiveScore) => `${s.runs}/${s.wickets} (${s.overs} ov)`;

// Suggested Ask questions for the India matches on screen.
export function liveSuggestions(matches: Pick<LiveMatch, "name" | "state">[]): string[] {
  const live = matches.find((m) => m.state === "live");
  const next = matches.find((m) => m.state === "upcoming");
  const done = matches.find((m) => m.state === "done");
  const out: string[] = [];
  if (live) out.push(`What does India need to win ${live.name}?`, "Who is on top right now?");
  if (next) out.push(`When does ${next.name} start?`);
  if (done) out.push(`How did ${done.name} end?`);
  if (out.length === 0) out.push("Is India playing any cricket right now?");
  return out.slice(0, 3);
}

export type LiveAskResponse = { ok: true; answer: string; asOf: string } | { ok: false; message: string; suggestions: string[] };
