import { describe, expect, it } from "vitest";
import { medalDelta, medalGap, medalTableAt, neighbours, topWithIndia } from "../lib/medals";
import type { Medal } from "../lib/schema";
import { MID, WINDOW_END, WINDOW_START, ist, makeEvent } from "./helpers";

const row = (t: number, code: string) => medalTableAt(t).find((r) => r.code === code)!;
const order = (t: number) => medalTableAt(t).map((r) => r.code);

describe("medalTableAt (real data)", () => {
  it("at window start equals the start table, India 5th", () => {
    expect(row(WINDOW_START, "IND")).toMatchObject({ gold: 16, silver: 25, bronze: 35, total: 76, rank: 5 });
    expect(order(WINDOW_START).slice(0, 10)).toEqual(["CHN", "JPN", "KOR", "UZB", "IND", "IRI", "THA", "KAZ", "BRN", "MAS"]);
  });

  it("mid-window counts only events that have ended", () => {
    // Done by 12:00: women's recurve gold, men's recurve bronze, women's golf gold + team silver.
    expect(row(MID, "IND")).toMatchObject({ gold: 18, silver: 26, bronze: 36 });
    // Cricket gold lands at 13:32, not a minute earlier.
    expect(row(ist("13:31"), "IND").gold).toBe(18);
    expect(row(ist("13:32"), "IND").gold).toBe(19);
  });

  it("at window end matches the real final table (equestrian on 4 Oct excluded)", () => {
    expect(row(WINDOW_END, "IND")).toMatchObject({ gold: 21, silver: 27, bronze: 37, total: 85, rank: 4 });
    expect(row(WINDOW_END, "CHN")).toMatchObject({ gold: 169, silver: 89, bronze: 83, rank: 1 });
    expect(row(WINDOW_END, "UZB")).toMatchObject({ gold: 21, silver: 25, bronze: 24, rank: 5 });
  });

  it("India vs Uzbekistan: equal golds, India ahead on silvers", () => {
    // 15:00: UZB 20 golds vs India 19, so UZB is ahead.
    expect(row(ist("15:00"), "UZB").rank).toBeLessThan(row(ist("15:00"), "IND").rank);
    // 17:00: both on 20 golds; India 26 silvers vs UZB 25, so India is ahead.
    const ind = row(ist("17:00"), "IND");
    const uzb = row(ist("17:00"), "UZB");
    expect(ind.gold).toBe(uzb.gold);
    expect(ind.silver).toBeGreaterThan(uzb.silver);
    expect([ind.rank, uzb.rank]).toEqual([4, 5]);
  });

  it("an event with two bronzes gives one bronze to each country (FS 97kg: IND, JPN)", () => {
    const before = ist("16:21");
    const after = ist("16:22");
    expect(row(after, "IND").bronze - row(before, "IND").bronze).toBe(1);
    expect(row(after, "JPN").bronze - row(before, "JPN").bronze).toBe(1);
  });
});

describe("medalTableAt (fixtures)", () => {
  const start: Medal[] = [
    { country: "India", code: "IND", gold: 1, silver: 1, bronze: 0 },
    { country: "Uzbekistan", code: "UZB", gold: 1, silver: 1, bronze: 0 },
    { country: "China", code: "CHN", gold: 0, silver: 0, bronze: 0 },
    { country: "Japan", code: "JPN", gold: 0, silver: 0, bronze: 0 },
  ];

  it("rows tied on gold, silver and bronze share a rank", () => {
    const table = medalTableAt(ist("09:00"), start, []);
    expect(table.map((r) => [r.code, r.rank])).toEqual([["IND", 1], ["UZB", 1], ["CHN", 3], ["JPN", 3]]);
  });

  it("silvers break a gold tie", () => {
    const e = makeEvent({ result: { gold: "CHN", silver: "UZB", bronze: [] } });
    const table = medalTableAt(ist("11:00"), start, [e]);
    expect(table.slice(0, 2).map((r) => [r.code, r.rank])).toEqual([["UZB", 1], ["IND", 2]]);
  });

  it("two bronzes from one event count for both countries", () => {
    const e = makeEvent(); // bronze: CHN, JPN
    const table = medalTableAt(ist("11:00"), start, [e]);
    expect(table.find((r) => r.code === "CHN")!.bronze).toBe(1);
    expect(table.find((r) => r.code === "JPN")!.bronze).toBe(1);
  });

  it("throws on an unknown country code", () => {
    const e = makeEvent({ result: { gold: "XXX", silver: "UZB", bronze: [] } });
    expect(() => medalTableAt(ist("11:00"), start, [e])).toThrow(/XXX/);
  });
});

describe("medalDelta", () => {
  it("counts India's medals won between two times", () => {
    expect(medalDelta("IND", WINDOW_START, WINDOW_END)).toEqual({ gold: 5, silver: 2, bronze: 2 });
    // 17:00 → 17:30: hockey gold (17:18) and Antim's silver (17:05).
    expect(medalDelta("IND", ist("17:00"), ist("17:30"))).toEqual({ gold: 1, silver: 1, bronze: 0 });
    expect(medalDelta("IND", ist("05:00"), ist("05:30"))).toEqual({ gold: 0, silver: 0, bronze: 0 });
  });
});

describe("topWithIndia", () => {
  it("keeps India when it is already in the top n", () => {
    const rows = topWithIndia(medalTableAt(WINDOW_END));
    expect(rows).toHaveLength(10);
    expect(rows.filter((r) => r.code === "IND")).toHaveLength(1);
  });

  it("pins India below the top n when it is outside", () => {
    const rows = topWithIndia(medalTableAt(WINDOW_START), 3);
    expect(rows.map((r) => r.code)).toEqual(["CHN", "JPN", "KOR", "IND"]);
  });
});

describe("medalGap / neighbours", () => {
  const m = (gold: number, silver: number, bronze: number): Medal => ({ country: "X", code: "XXX", gold, silver, bronze });

  it("names the deciding tier, pluralised", () => {
    expect(medalGap(m(20, 26, 37), m(20, 25, 23))).toBe("1 silver");
    expect(medalGap(m(37, 43, 67), m(20, 26, 37))).toBe("17 golds");
    expect(medalGap(m(1, 1, 3), m(1, 1, 1))).toBe("2 bronzes");
    expect(medalGap(m(1, 1, 1), m(1, 1, 1))).toBe("level");
  });

  it("finds India's neighbours at 16:30: Korea above, Uzbekistan one silver behind", () => {
    const table = medalTableAt(ist("16:30"));
    const { above, below } = neighbours(table);
    expect(above?.code).toBe("KOR");
    expect(below?.code).toBe("UZB");
    expect(medalGap(table.find((r) => r.code === "IND")!, below!)).toBe("1 silver");
  });

  it("returns nulls at the edges and for an unknown code", () => {
    const table = medalTableAt(WINDOW_END);
    expect(neighbours(table, "CHN").above).toBeNull();
    expect(neighbours(table, table.at(-1)!.code).below).toBeNull();
    expect(neighbours(table, "ZZZ")).toEqual({ above: null, below: null });
  });
});
