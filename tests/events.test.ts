import { describe, expect, it } from "vitest";
import { eventStatus, istDate, thisWeek } from "../lib/live/events";
import { indiaEvents } from "../lib/schema";

const ev = (startDate: string, endDate: string) => ({ startDate, endDate });
// Instants given in IST, so the tests don't depend on the machine's time zone.
const at = (iso: string) => new Date(`${iso}+05:30`);

describe("eventStatus (IST dates)", () => {
  const e = ev("2026-12-14", "2026-12-19");

  it("is upcoming before the start date, on through the end date, ended after", () => {
    expect(eventStatus(e, at("2026-12-13T23:59:00"))).toBe("upcoming");
    expect(eventStatus(e, at("2026-12-14T00:00:00"))).toBe("on");
    expect(eventStatus(e, at("2026-12-19T23:59:00"))).toBe("on");
    expect(eventStatus(e, at("2026-12-20T00:00:00"))).toBe("ended");
  });

  it("uses the IST day, not UTC: 00:30 IST on the 14th is 19:00 UTC on the 13th", () => {
    const now = new Date("2026-12-13T19:00:00Z");
    expect(istDate(now)).toBe("2026-12-14");
    expect(eventStatus(e, now)).toBe("on");
  });

  it("handles a one-day event", () => {
    expect(eventStatus(ev("2026-12-15", "2026-12-15"), at("2026-12-15T12:00:00"))).toBe("on");
  });
});

describe("thisWeek", () => {
  it("lists on-now events (ending soonest first), then upcoming (starting soonest first), and drops ended ones", () => {
    const list = [ev("2026-12-01", "2026-12-10"), ev("2026-12-14", "2026-12-22"), ev("2026-12-11", "2026-12-19"), ev("2026-12-30", "2026-12-31"), ev("2026-12-20", "2026-12-21")];
    const { on, upcoming } = thisWeek(list, at("2026-12-15T12:00:00"));
    expect(on.map((e) => e.endDate)).toEqual(["2026-12-19", "2026-12-22"]);
    expect(upcoming.map((e) => e.startDate)).toEqual(["2026-12-20", "2026-12-30"]);
  });

  it("on 15 Dec 2026 all five verified events are on", () => {
    expect(thisWeek(indiaEvents, at("2026-12-15T12:00:00")).on).toHaveLength(5);
  });
});

describe("data/india_events.json", () => {
  it("has unique ids and dates in order", () => {
    expect(new Set(indiaEvents.map((e) => e.id)).size).toBe(indiaEvents.length);
    for (const e of indiaEvents) expect(e.startDate <= e.endDate).toBe(true);
  });
});
