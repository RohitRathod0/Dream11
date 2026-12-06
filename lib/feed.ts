import { events as allEvents, type Event } from "./schema";
import { toMs, viewAt, type EventView } from "./replay";

export type IndiaFeed = { live: EventView[]; next: EventView[]; done: EventView[] };

// India's events at time t: live (featured first, then by start), next by start time,
// done with the most recent first.
export function indiaFeed(t: number, events: Event[] = allEvents): IndiaFeed {
  const views = events.filter((e) => e.indiaAthletes.length > 0).map((e) => viewAt(e, t));
  const byStart = (a: EventView, b: EventView) => toMs(a.startIST) - toMs(b.startIST);
  return {
    live: views.filter((v) => v.status === "live").sort((a, b) => Number(b.featured) - Number(a.featured) || byStart(a, b)),
    next: views.filter((v) => v.status === "upcoming").sort(byStart),
    done: views.filter((v) => v.status === "done").sort((a, b) => toMs(b.endIST) - toMs(a.endIST)),
  };
}

export type MedalMoment = { id: string; name: string; atMs: number; outcome: "gold" | "silver" | "bronze" };

// The instants India won a medal, from the events already done in the feed (so never ahead of t),
// earliest first. Drawn as markers on the replay timeline.
export function medalMoments(feed: IndiaFeed): MedalMoment[] {
  return feed.done
    .flatMap((v) => (v.indiaOutcome && v.indiaOutcome !== "none" ? [{ id: v.id, name: v.name, atMs: toMs(v.endIST), outcome: v.indiaOutcome }] : []))
    .sort((a, b) => a.atMs - b.atMs);
}
