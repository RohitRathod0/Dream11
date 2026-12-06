import { describe, expect, it } from "vitest";
import { AWAY_OPTIONS, bucketFor, catchUpContext, deltaLine, fallbackBullets, hasNews, stepAt, steps } from "../lib/catchup";
import { events } from "../lib/schema";
import { toMs } from "../lib/replay";
import { MID, WINDOW_END, WINDOW_START, ist, makeEvent } from "./helpers";

describe("steps and buckets", () => {
  it("has a step every 30 minutes from 05:00 to 19:00", () => {
    const s = steps();
    expect(s).toHaveLength(29);
    expect(s[0]).toBe(WINDOW_START);
    expect(s.at(-1)).toBe(WINDOW_END);
  });

  it("always rounds t down to a step, never up", () => {
    expect(stepAt(ist("12:29"))).toBe(ist("12:00"));
    expect(stepAt(ist("12:30"))).toBe(ist("12:30"));
    expect(stepAt(ist("04:00"))).toBe(WINDOW_START);
    expect(stepAt(ist("20:00"))).toBe(WINDOW_END);
  });

  it("maps (t, option) to a key and window", () => {
    expect(bucketFor(ist("12:10"), "1h")).toEqual({ key: "1h@12:00", from: ist("11:00"), to: ist("12:00") });
    expect(bucketFor(ist("12:45"), "3h")).toEqual({ key: "3h@12:30", from: ist("09:30"), to: ist("12:30") });
    expect(bucketFor(ist("12:45"), "morning")).toEqual({ key: "morning@12:30", from: WINDOW_START, to: ist("12:30") });
  });

  it("clamps windows to the replay start", () => {
    expect(bucketFor(ist("08:00"), "6h").from).toBe(WINDOW_START);
  });
});

describe("catchUpContext (real data)", () => {
  it("11:00–12:00: men's recurve bronze, live cricket update, +1 B", () => {
    const c = catchUpContext(ist("11:00"), MID);
    expect(c.window).toEqual({ from: "11:00", to: "12:00" });
    expect(c.results.map((r) => [r.event, r.outcome])).toEqual([[expect.stringMatching(/recurve/i), "bronze"]]);
    expect(c.updates.some((u) => u.at === "11:42")).toBe(true);
    expect(c.delta).toEqual({ gold: 0, silver: 0, bronze: 1 });
    expect(deltaLine(c.delta)).toBe("+1 B");
    expect(c.india).toMatchObject({ gold: 18, silver: 26, bronze: 36 });
  });

  it("whole day: 5 G, 2 S, 2 B and rank 5 → 4", () => {
    const c = catchUpContext(WINDOW_START, WINDOW_END);
    expect(deltaLine(c.delta)).toBe("+5 G, +2 S, +2 B");
    expect(c.india).toMatchObject({ gold: 21, silver: 27, bronze: 37, rank: 4, rankBefore: 5 });
    expect(c.results).toHaveLength(18);
    expect(c.updates).toEqual([]); // nothing is live at the end
  });

  it("an empty window has no news", () => {
    const c = catchUpContext(WINDOW_START, WINDOW_START);
    expect(hasNews(c)).toBe(false);
    expect(fallbackBullets(c)).toEqual(["Nothing new for India in this window."]);
    expect(deltaLine(c.delta)).toBe("No new medals");
  });

  it("never contains anything that happens after the window end (every step × option)", () => {
    const india = events.filter((e) => e.indiaAthletes.length > 0);
    for (const t of steps()) {
      for (const o of AWAY_OPTIONS) {
        const b = bucketFor(t, o.id);
        const text = JSON.stringify(catchUpContext(b.from, b.to));
        for (const e of india) {
          if (toMs(e.endIST) > b.to && e.resultSummary) expect(text).not.toContain(e.resultSummary);
          for (const s of e.snapshots) if (toMs(s.atIST) > b.to) expect(text).not.toContain(s.summary);
        }
      }
    }
  });
});

describe("catchUpContext (fixtures)", () => {
  const ev = (id: string, start: string, end: string, over = {}) =>
    makeEvent({ id, name: id, indiaAthletes: ["X"], indiaOutcome: "none", result: { gold: "CHN", silver: "JPN", bronze: [] }, startIST: `2026-10-03T${start}:00+05:30`, endIST: `2026-10-03T${end}:00+05:30`, ...over });
  const start = [
    { country: "India", code: "IND", gold: 0, silver: 0, bronze: 0 },
    { country: "China", code: "CHN", gold: 0, silver: 0, bronze: 0 },
    { country: "Japan", code: "JPN", gold: 0, silver: 0, bronze: 0 },
  ];

  it("window is (from, to]: an event ending exactly at `from` is excluded, at `to` included", () => {
    const evs = [ev("at-from", "09:00", "10:00"), ev("at-to", "09:00", "11:00")];
    expect(catchUpContext(ist("10:00"), ist("11:00"), evs, start).results.map((r) => r.event)).toEqual(["at-to"]);
  });

  it("lists events that started in the window and are still live", () => {
    const evs = [ev("new", "10:30", "13:00"), ev("old", "09:00", "13:00")];
    expect(catchUpContext(ist("10:00"), ist("11:00"), evs, start).started.map((s) => s.event)).toEqual(["new"]);
  });

  it("caps fallback bullets at 5", () => {
    const evs = Array.from({ length: 7 }, (_, i) => ev(`e${i}`, "09:00", `10:0${i}`));
    const b = fallbackBullets(catchUpContext(ist("09:30"), ist("11:00"), evs, start));
    expect(b).toHaveLength(5);
    expect(b[4]).toBe("…and 3 more updates");
  });
});
