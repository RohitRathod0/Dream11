import { z } from "zod";
import gamesJson from "../data/games.json";
import medalStartJson from "../data/medal_start.json";
import medalFinalJson from "../data/medal_final.json";
import eventsJson from "../data/events.json";
import sportsJson from "../data/sports_rules.json";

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

export const games: Games = Games.parse(gamesJson);
export const medalStart: Medal[] = MedalStart.parse(medalStartJson).table;
export const medalFinal = MedalFinal.parse(medalFinalJson);
export const events: Event[] = z.array(Event).parse(eventsJson);
export const sports: Sport[] = z.array(Sport).parse(sportsJson);
