import type { Event } from "../lib/schema";

export const ist = (hhmm: string) => new Date(`2026-10-03T${hhmm}:00+05:30`).getTime();

export const WINDOW_START = ist("05:00");
export const MID = ist("12:00");
export const WINDOW_END = ist("19:00");

export function makeEvent(over: Partial<Event> = {}): Event {
  return {
    id: "test",
    sport: "wrestling",
    name: "Test event",
    indiaAthletes: [],
    startIST: "2026-10-03T10:00:00+05:30",
    endIST: "2026-10-03T11:00:00+05:30",
    endSource: "result_pdf",
    isMedalEvent: true,
    featured: false,
    snapshots: [],
    result: { gold: "IND", silver: "UZB", bronze: ["CHN", "JPN"] },
    indiaOutcome: null,
    source: "https://example.com/a",
    ...over,
  };
}
