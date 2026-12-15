"use client";

import { useSyncExternalStore } from "react";
import { thisWeek } from "@/lib/live/events";
import { indiaEvents, type IndiaEvent } from "@/lib/schema";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const fmt = (d: string) => day.format(new Date(`${d}T00:00:00Z`));
const dates = (e: IndiaEvent) => (e.startDate === e.endDate ? fmt(e.startDate) : `${fmt(e.startDate)} – ${fmt(e.endDate)}`);

function Card({ event, on }: { event: IndiaEvent; on: boolean }) {
  return (
    <article className="rounded-2xl bg-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {event.sport} · {dates(event)}
        </p>
        {on && <span className="shrink-0 rounded-md bg-live px-2 py-0.5 text-[10px] font-bold text-white">ON NOW</span>}
      </div>
      <h3 className="mt-0.5 leading-snug font-semibold">{event.name}</h3>
      <p className="text-xs text-muted">{event.location}</p>
      <a href={event.officialUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-saffron hover:underline">
        Live results ↗
      </a>
    </article>
  );
}

// India this week: events in sports with no free live feed, on now first, then coming up.
// "Now" is read in the browser only: the page is prerendered, so a server date would go stale.
// The day only matters, so one read per mount is enough (no subscription).
const noop = () => () => {};
const browserNow = () => new Date().toISOString().slice(0, 13); // stable within the hour
const serverNow = () => null;

export default function IndiaThisWeek() {
  const hour = useSyncExternalStore(noop, browserNow, serverNow);
  if (!hour) return null;
  const { on, upcoming } = thisWeek(indiaEvents, new Date(`${hour}:00:00Z`));
  if (on.length + upcoming.length === 0) return null;
  return (
    <section aria-label="India this week">
      <h2 className="mb-1 font-display text-xl font-bold tracking-wide">INDIA THIS WEEK</h2>
      <p className="mb-3 text-xs text-muted">Live scores for these sports aren&apos;t available from a free feed; tap through for official results.</p>
      <div className="space-y-2.5">
        {on.map((e) => (
          <Card key={e.id} event={e} on />
        ))}
        {upcoming.length > 0 && <p className="pt-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Coming up</p>}
        {upcoming.map((e) => (
          <Card key={e.id} event={e} on={false} />
        ))}
      </div>
    </section>
  );
}
