import { events as allEvents, type Event } from "./schema";
import { toMs, viewAt, type EventView } from "./replay";

export type IndiaFeed = { live: EventView[]; next: EventView[]; done: EventView[] };

// India's events at time t: live and next by start time, done with the most recent first.
export function indiaFeed(t: number, events: Event[] = allEvents): IndiaFeed {
  const views = events.filter((e) => e.indiaAthletes.length > 0).map((e) => viewAt(e, t));
  const byStart = (a: EventView, b: EventView) => toMs(a.startIST) - toMs(b.startIST);
  return {
    live: views.filter((v) => v.status === "live").sort(byStart),
    next: views.filter((v) => v.status === "upcoming").sort(byStart),
    done: views.filter((v) => v.status === "done").sort((a, b) => toMs(b.endIST) - toMs(a.endIST)),
  };
}
