import { describe, expect, it } from "vitest";
import { events } from "../lib/schema";
import { eventStatus, eventsAt, latestSnapshot, viewAt } from "../lib/replay";
import { MID, WINDOW_END, WINDOW_START, ist, makeEvent } from "./helpers";

const byId = (id: string) => events.find((e) => e.id === id)!;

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
    expect(v.snapshots.map((s) => s.atIST.slice(11, 16))).toEqual(["10:14", "10:44", "11:42"]);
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
