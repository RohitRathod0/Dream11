import type { IndiaEvent } from "../schema";

export type IndiaEventStatus = "on" | "upcoming" | "ended";

const istDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

// Today's date in IST as YYYY-MM-DD, so it compares directly with the events' dates.
export const istDate = (now: Date): string => istDay.format(now);

// "on" from the start date through the end date (inclusive, IST calendar days).
export function eventStatus(event: Pick<IndiaEvent, "startDate" | "endDate">, now: Date): IndiaEventStatus {
  const today = istDate(now);
  if (today < event.startDate) return "upcoming";
  if (today > event.endDate) return "ended";
  return "on";
}

// On now first (ending soonest first), then coming up (starting soonest first). Ended events are dropped.
export function thisWeek<T extends Pick<IndiaEvent, "startDate" | "endDate">>(events: T[], now: Date): { on: T[]; upcoming: T[] } {
  return {
    on: events.filter((e) => eventStatus(e, now) === "on").sort((a, b) => a.endDate.localeCompare(b.endDate)),
    upcoming: events.filter((e) => eventStatus(e, now) === "upcoming").sort((a, b) => a.startDate.localeCompare(b.startDate)),
  };
}
