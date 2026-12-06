import { describe, expect, it } from "vitest";
import { indiaFeed } from "../lib/feed";
import { MID, WINDOW_END, WINDOW_START, ist, makeEvent } from "./helpers";

const ids = (views: { id: string }[]) => views.map((v) => v.id);

describe("indiaFeed (real data)", () => {
  it("at window start: golf is live, archery is next, nothing done", () => {
    const f = indiaFeed(WINDOW_START);
    expect(ids(f.live)).toEqual(["glf-w-team", "glf-w-ind", "glf-m-team"]);
    expect(f.next[0].id).toBe("arc-w-recurve-ind");
    expect(f.done).toEqual([]);
  });

  it("mid-window: cricket live without result, hockey next, latest result first", () => {
    const f = indiaFeed(MID);
    const cricket = f.live.find((v) => v.id === "ckt-m")!;
    expect(cricket.result).toBeNull();
    expect(ids(f.next)).toEqual(["hoc-m"]);
    expect(ids(f.done)).toEqual(["arc-m-recurve-ind", "glf-w-team", "glf-w-ind", "arc-w-recurve-ind"]);
    expect(f.done.every((v) => v.result !== null)).toBe(true);
  });

  it("at window end: everything is done", () => {
    const f = indiaFeed(WINDOW_END);
    expect(f.live).toEqual([]);
    expect(f.next).toEqual([]);
    expect(f.done).toHaveLength(18);
  });

  it("every view is consistent across the day", () => {
    for (let t = WINDOW_START; t <= WINDOW_END; t += 30 * 60 * 1000) {
      const f = indiaFeed(t);
      expect(f.live.length + f.next.length + f.done.length).toBe(18);
    }
  });
});

describe("indiaFeed (fixtures)", () => {
  it("excludes events without Indian athletes", () => {
    const events = [makeEvent({ id: "a" }), makeEvent({ id: "b", indiaAthletes: ["X"], indiaOutcome: "gold" })];
    const f = indiaFeed(ist("10:30"), events);
    expect(ids(f.live)).toEqual(["b"]);
  });

  it("sorts live and next by start time", () => {
    const ev = (id: string, start: string, end: string) =>
      makeEvent({ id, indiaAthletes: ["X"], indiaOutcome: "none", startIST: `2026-10-03T${start}:00+05:30`, endIST: `2026-10-03T${end}:00+05:30` });
    const f = indiaFeed(ist("09:30"), [ev("late", "09:00", "12:00"), ev("early", "08:00", "12:00"), ev("n2", "11:00", "12:00"), ev("n1", "10:00", "12:00")]);
    expect(ids(f.live)).toEqual(["early", "late"]);
    expect(ids(f.next)).toEqual(["n1", "n2"]);
  });
});
