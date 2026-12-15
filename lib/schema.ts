import { z } from "zod";
import gamesJson from "../data/games.json";
import medalStartJson from "../data/medal_start.json";
import medalFinalJson from "../data/medal_final.json";
import eventsJson from "../data/events.json";
import sportsJson from "../data/sports_rules.json";
import whatsNeededJson from "../data/ai/whats_needed.json";
import catchUpJson from "../data/ai/catch_up.json";
import rulesJson from "../data/ai/rules.json";
import indiaEventsJson from "../data/india_events.json";

// One or more https URLs separated by " ; ".
export const Source = z
  .string()
  .refine(
    (s) => s.split(" ; ").every((u) => /^https:\/\/\S+$/.test(u)),
    "source must be one or more https URLs separated by ' ; '",
  );

// ISO timestamp with an explicit +05:30 (IST) offset.
export const IsoIST = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+05:30$/, "must be ISO with +05:30");

const Code = z.string().regex(/^[A-Z]{3}$/);

export const Medal = z.object({
  country: z.string().min(1),
  code: Code,
  gold: z.number().int().min(0),
  silver: z.number().int().min(0),
  bronze: z.number().int().min(0),
});
export type Medal = z.infer<typeof Medal>;

export const Result = z.object({
  gold: Code,
  silver: Code,
  bronze: z.array(Code).max(2),
});
export type Result = z.infer<typeof Result>;

export const Snapshot = z.object({
  atIST: IsoIST,
  summary: z.string().min(1),
  // true when atIST is the scheduled start of the next round, not a timestamp from the source.
  timeApprox: z.boolean(),
  source: Source,
});
export type Snapshot = z.infer<typeof Snapshot>;

// Where an India event was held: the official venue name and its city.
export const Venue = z.object({ name: z.string().min(1), city: z.string().min(1), source: Source });
export type Venue = z.infer<typeof Venue>;

// The official Player of the Match award. Only set where a source names one; it is a result,
// so it stays hidden until the event has ended in replay time.
export const PlayerOfMatch = z.object({ name: z.string().min(1), reason: z.string().min(1), source: Source });
export type PlayerOfMatch = z.infer<typeof PlayerOfMatch>;

export const Event = z.object({
  id: z.string().min(1),
  sport: z.string().min(1),
  name: z.string().min(1),
  indiaAthletes: z.array(z.string()),
  startIST: IsoIST,
  endIST: IsoIST,
  // How endIST was established: official medallists-PDF timestamp, first news report of the result,
  // scheduled session end from the official schedule, or placeholder (replay window end).
  endSource: z.enum(["result_pdf", "news", "schedule", "placeholder"]),
  isMedalEvent: z.boolean(),
  featured: z.boolean(),
  snapshots: z.array(Snapshot),
  result: Result.nullable(),
  indiaOutcome: z.enum(["gold", "silver", "bronze", "none"]).nullable(),
  resultSummary: z.string().optional(),
  venue: Venue.optional(),
  playerOfMatch: PlayerOfMatch.optional(),
  note: z.string().optional(),
  source: Source,
});
export type Event = z.infer<typeof Event>;

export const Games = z.object({
  name: z.string(),
  host: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  timezone: z.string(),
  replayDay: z.string(),
  replayStartIST: IsoIST,
  replayEndIST: IsoIST,
  source: Source,
});
export type Games = z.infer<typeof Games>;

export const Sport = z.object({ id: z.string(), name: z.string(), source: Source });
export type Sport = z.infer<typeof Sport>;

export const MedalStart = z.object({ note: z.string(), source: Source, table: z.array(Medal) });

export const MedalFinal = z.object({
  note: z.string(),
  source: Source,
  table: z.array(Medal),
  afterWindow: z.array(z.object({ name: z.string(), result: Result, source: Source })),
});

// "India this week": events in sports with no free live feed. Dates are IST calendar days.
const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD");
export const IndiaEvent = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    sport: z.string().min(1),
    location: z.string().min(1),
    startDate: IsoDate,
    endDate: IsoDate,
    officialUrl: z.string().regex(/^https:\/\/\S+$/),
    source: Source,
  })
  .refine((e) => e.startDate <= e.endDate, "startDate must not be after endDate");
export type IndiaEvent = z.infer<typeof IndiaEvent>;

// ---------- Precomputed AI output (data/ai/*.json, written by scripts/precompute.ts) ----------

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
// Sentence ends: . ! ? followed by whitespace or the end (so "2.5" and "57kg" don't count).
const sentences = (s: string) => (s.trim().match(/[.!?](?=\s|$)/g) ?? []).length || 1;

// F4: ≤2 sentences on India's position and what it needs.
export const WhatsNeededOut = z.object({
  text: z.string().min(1).max(320).refine((s) => sentences(s) <= 2, "at most 2 sentences"),
});
// F5: ≤5 short bullet lines (the medal delta line is computed in code, not by the model).
export const CatchUpOut = z.object({
  bullets: z.array(z.string().min(1).max(160)).min(1).max(5),
});
// F6: what wins, how scoring works, one thing to watch, ≤80 words in total.
export const RulesOut = z
  .object({ wins: z.string().min(1), scoring: z.string().min(1), watch: z.string().min(1) })
  .refine((r) => words(`${r.wins} ${r.scoring} ${r.watch}`) <= 80, "at most 80 words in total");

const Generated = z.object({
  provider: z.enum(["gemini", "groq", "none"]), // "none": written by code, no model call
  model: z.string(),
  hash: z.string(), // hash of the prompt input; a changed input means the entry is regenerated
});

export const WhatsNeededFile = z.object({ entries: z.record(z.string(), WhatsNeededOut.and(Generated)) });
export const CatchUpFile = z.object({
  entries: z.record(z.string(), CatchUpOut.and(Generated).and(z.object({ from: z.string(), to: z.string() }))),
});
export const RulesFile = z.object({ entries: z.record(z.string(), RulesOut.and(Generated)) });

export const games: Games = Games.parse(gamesJson);
export const medalStart: Medal[] = MedalStart.parse(medalStartJson).table;
export const medalFinal = MedalFinal.parse(medalFinalJson);
export const events: Event[] = z.array(Event).parse(eventsJson);
export const sports: Sport[] = z.array(Sport).parse(sportsJson);
export const aiWhatsNeeded = WhatsNeededFile.parse(whatsNeededJson).entries;
export const aiCatchUp = CatchUpFile.parse(catchUpJson).entries;
export const aiRules = RulesFile.parse(rulesJson).entries;
export const indiaEvents: IndiaEvent[] = z.array(IndiaEvent).parse(indiaEventsJson);
