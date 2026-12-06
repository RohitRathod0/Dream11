import { describe, expect, it } from "vitest";
import { CatchUpOut, Event, IsoIST, Result, RulesOut, Source, WhatsNeededOut, aiCatchUp, aiRules, aiWhatsNeeded, events, games, medalStart, sports } from "../lib/schema";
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

describe("AI output schemas", () => {
  it("What's needed: at most 2 sentences", () => {
    expect(WhatsNeededOut.safeParse({ text: "India lead 2–1. A draw is not enough." }).success).toBe(true);
    expect(WhatsNeededOut.safeParse({ text: "Aman won 2.5 points in 57kg. He needs one more win." }).success).toBe(true);
    expect(WhatsNeededOut.safeParse({ text: "One. Two. Three." }).success).toBe(false);
    expect(WhatsNeededOut.safeParse({ text: "" }).success).toBe(false);
  });

  it("Catch me up: 1–5 bullets", () => {
    expect(CatchUpOut.safeParse({ bullets: ["a"] }).success).toBe(true);
    expect(CatchUpOut.safeParse({ bullets: ["a", "b", "c", "d", "e", "f"] }).success).toBe(false);
    expect(CatchUpOut.safeParse({ bullets: [] }).success).toBe(false);
  });

  it("Rules: at most 80 words in total", () => {
    const w = (n: number) => Array(n).fill("word").join(" ");
    expect(RulesOut.safeParse({ wins: w(30), scoring: w(30), watch: w(20) }).success).toBe(true);
    expect(RulesOut.safeParse({ wins: w(30), scoring: w(30), watch: w(21) }).success).toBe(false);
  });

  it("the committed data/ai files parse, and their keys point at real data", () => {
    for (const key of Object.keys(aiWhatsNeeded)) {
      const [id, i] = key.split(":");
      const e = events.find((x) => x.id === id);
      expect(e?.featured).toBe(true);
      expect(e!.snapshots[Number(i)]).toBeDefined();
    }
    for (const key of Object.keys(aiRules)) expect(sports.some((s) => s.id === key)).toBe(true);
    for (const key of Object.keys(aiCatchUp)) expect(key).toMatch(/^(1h|3h|6h|morning)@\d{2}:[03]0$/);
  });
});
