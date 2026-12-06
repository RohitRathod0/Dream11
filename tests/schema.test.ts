import { describe, expect, it } from "vitest";
import { Event, IsoIST, Result, Source, events, games, medalStart, sports } from "../lib/schema";
import { makeEvent } from "./helpers";

describe("schema", () => {
  it("loads all data files", () => {
    expect(events).toHaveLength(44);
    expect(sports.length).toBeGreaterThan(0);
    expect(medalStart.find((m) => m.code === "IND")).toMatchObject({ gold: 16, silver: 25, bronze: 35 });
    expect(games.replayStartIST).toBe("2026-10-03T05:00:00+05:30");
  });

  it("accepts one or several https sources", () => {
    expect(Source.safeParse("https://a.com/x").success).toBe(true);
    expect(Source.safeParse("https://a.com/x ; https://b.com/y").success).toBe(true);
    expect(Source.safeParse("http://a.com").success).toBe(false);
    expect(Source.safeParse("").success).toBe(false);
  });

  it("requires timestamps with an IST offset", () => {
    expect(IsoIST.safeParse("2026-10-03T05:00:00+05:30").success).toBe(true);
    expect(IsoIST.safeParse("2026-10-03T05:00:00Z").success).toBe(false);
  });

  it("allows at most two bronzes", () => {
    expect(Result.safeParse({ gold: "IND", silver: "JPN", bronze: ["CHN", "KOR"] }).success).toBe(true);
    expect(Result.safeParse({ gold: "IND", silver: "JPN", bronze: ["CHN", "KOR", "UZB"] }).success).toBe(false);
  });

  it("rejects an event without a source or with a bad endSource", () => {
    expect(Event.safeParse(makeEvent()).success).toBe(true);
    expect(Event.safeParse({ ...makeEvent(), source: undefined }).success).toBe(false);
    expect(Event.safeParse({ ...makeEvent(), endSource: "guess" }).success).toBe(false);
  });
});
