import { events as allEvents, games, type Event, type Snapshot } from "./schema";

export type Status = "upcoming" | "live" | "done";

// The replay clock is a plain epoch-ms number.
export const toMs = (iso: string): number => new Date(iso).getTime();

export const REPLAY_START = toMs(games.replayStartIST);
export const REPLAY_END = toMs(games.replayEndIST);

// One clock tick: move dtMs of real time forward at `speed`, never past `end`.
export function advance(t: number, speed: number, dtMs: number, end: number = REPLAY_END): number {
  return Math.min(end, t + speed * dtMs);
}

const istFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// "HH:MM" in IST, identical on server and client.
export const formatIST = (ms: number): string => istFormat.format(ms);

// An event is done from the moment it ends (its result becomes visible exactly at endIST).
export function eventStatus(event: Event, t: number): Status {
  if (t >= toMs(event.endIST)) return "done";
  if (t >= toMs(event.startIST)) return "live";
  return "upcoming";
}

export function latestSnapshot(event: Event, t: number): Snapshot | null {
  let latest: Snapshot | null = null;
  for (const s of event.snapshots) if (toMs(s.atIST) <= t) latest = s;
  return latest;
}

// What is knowable about an event at time t: no result, outcome, result text or Player of the Match
// before it ends, and no snapshot from the future.
export type EventView = Omit<Event, "result" | "indiaOutcome" | "resultSummary" | "playerOfMatch"> & {
  status: Status;
  result: Event["result"];
  indiaOutcome: Event["indiaOutcome"];
  resultSummary?: string;
  playerOfMatch?: Event["playerOfMatch"];
};

export function viewAt(event: Event, t: number): EventView {
  const status = eventStatus(event, t);
  const done = status === "done";
  const { result, indiaOutcome, resultSummary, playerOfMatch, ...rest } = event;
  return {
    ...rest,
    status,
    snapshots: event.snapshots.filter((s) => toMs(s.atIST) <= t),
    result: done ? result : null,
    indiaOutcome: done ? indiaOutcome : null,
    ...(done && resultSummary ? { resultSummary } : {}),
    ...(done && playerOfMatch ? { playerOfMatch } : {}),
  };
}

export function eventsAt(t: number, events: Event[] = allEvents): EventView[] {
  return events.map((e) => viewAt(e, t));
}
