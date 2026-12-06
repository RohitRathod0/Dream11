import { describe, expect, it } from "vitest";
import { events } from "../lib/schema";
import { REPLAY_END, REPLAY_START, advance, eventStatus, eventsAt, formatIST, latestSnapshot, viewAt } from "../lib/replay";
import { MID, WINDOW_END, WINDOW_START, ist, makeEvent } from "./helpers";

const byId = (id: string) => events.find((e) => e.id === id)!;

describe("clock", () => {
  it("replay bounds come from games.json", () => {
    expect(REPLAY_START).toBe(WINDOW_START);
    expect(REPLAY_END).toBe(WINDOW_END);
  });

  it("advance moves speed × real time and stops at the end", () => {
    expect(advance(ist("10:00"), 60, 1000)).toBe(ist("10:01"));
    expect(advance(ist("10:00"), 1, 250)).toBe(ist("10:00") + 250);
    expect(advance(ist("18:59"), 60, 5000)).toBe(WINDOW_END);
  });

  it("formatIST shows 24h IST time", () => {
    expect(formatIST(ist("05:00"))).toBe("05:00");
    expect(formatIST(ist("17:18"))).toBe("17:18");
    expect(formatIST(Date.UTC(2026, 9, 3, 0, 0))).toBe("05:30");
  });
});

describe("eventStatus", () => {
  const e = makeEvent(); // 10:00–11:00

  it("is upcoming before start, live during, done from the end instant", () => {
    expect(eventStatus(e, ist("09:59"))).toBe("upcoming");
    expect(eventStatus(e, ist("10:00"))).toBe("live");
    expect(eventStatus(e, ist("10:59"))).toBe("live");
    expect(eventStatus(e, ist("11:00"))).toBe("done");
  });

  it("treats an instant event (start = end) as upcoming then done", () => {
    const instant = makeEvent({ startIST: "2026-10-03T11:00:00+05:30" });
    expect(eventStatus(instant, ist("10:59"))).toBe("upcoming");
    expect(eventStatus(instant, ist("11:00"))).toBe("done");
  });
});

describe("latestSnapshot", () => {
  const cricket = byId("ckt-m");

  it("returns null before the first snapshot", () => {
    expect(latestSnapshot(cricket, ist("10:13"))).toBeNull();
  });

  it("returns the most recent snapshot at or before t", () => {
    expect(latestSnapshot(cricket, ist("10:14"))?.atIST).toBe("2026-10-03T10:14:00+05:30");
    expect(latestSnapshot(cricket, MID)?.atIST).toBe("2026-10-03T11:42:00+05:30");
  });
});

describe("viewAt / eventsAt", () => {
  it("at window start: India's first-day events are upcoming or live, no results", () => {
    const views = eventsAt(WINDOW_START);
    expect(views).toHaveLength(events.length);
    expect(views.every((v) => v.status !== "done")).toBe(true);
    expect(views.every((v) => v.result === null && v.indiaOutcome === null)).toBe(true);
    expect(views.find((v) => v.id === "glf-w-ind")!.status).toBe("live");
  });

  it("mid-window: hides the result and future snapshots of a live event", () => {
    const v = viewAt(byId("ckt-m"), MID);
    expect(v.status).toBe("live");
    expect(v.result).toBeNull();
    expect(v.indiaOutcome).toBeNull();
    expect(v.resultSummary).toBeUndefined();
    expect(v.playerOfMatch).toBeUndefined();
    expect(v.venue?.name).toBe("Korogi Athletic Park"); // where it is played is known before it ends
    expect(v.snapshots.map((s) => s.atIST.slice(11, 16))).toEqual(["10:14", "10:44", "11:42"]);
  });

  it("shows Player of the Match only from the instant the event ends", () => {
    const e = makeEvent({ playerOfMatch: { name: "A. Player", reason: "Top score.", source: "https://example.com/p" } });
    expect(viewAt(e, ist("10:59")).playerOfMatch).toBeUndefined();
    expect(viewAt(e, ist("11:00")).playerOfMatch?.name).toBe("A. Player");
  });

  it("mid-window: shows the result of an event that has ended", () => {
    const v = viewAt(byId("arc-w-recurve-ind"), MID);
    expect(v.status).toBe("done");
    expect(v.result?.gold).toBe("IND");
    expect(v.indiaOutcome).toBe("gold");
    expect(v.resultSummary).toBeDefined();
  });

  it("at window end: every event is done with its result", () => {
    const views = eventsAt(WINDOW_END);
    expect(views.every((v) => v.status === "done" && v.result !== null)).toBe(true);
  });
});
