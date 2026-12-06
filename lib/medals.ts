import { events as allEvents, medalStart, type Event, type Medal } from "./schema";
import { toMs } from "./replay";

export type MedalRow = Medal & { rank: number; total: number };

const better = (a: Medal, b: Medal) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze;

// Start table plus every medal from events that have ended by t, ranked gold → silver → bronze.
// Rows tied on all three share a rank; ties are listed by country name.
export function medalTableAt(t: number, start: Medal[] = medalStart, events: Event[] = allEvents): MedalRow[] {
  const table = new Map(start.map((m) => [m.code, { ...m }]));
  const bump = (code: string, k: "gold" | "silver" | "bronze") => {
    const row = table.get(code);
    if (!row) throw new Error(`unknown country code ${code}`);
    row[k]++;
  };
  for (const e of events) {
    if (!e.result || t < toMs(e.endIST)) continue;
    bump(e.result.gold, "gold");
    bump(e.result.silver, "silver");
    for (const b of e.result.bronze) bump(b, "bronze");
  }
  const rows = [...table.values()].sort((a, b) => better(a, b) || a.country.localeCompare(b.country));
  return rows.map((m) => ({
    ...m,
    total: m.gold + m.silver + m.bronze,
    rank: 1 + rows.filter((o) => better(o, m) < 0).length,
  }));
}

// Medals a country won between two replay times (from < to).
export function medalDelta(code: string, from: number, to: number, events: Event[] = allEvents) {
  const at = (t: number) => medalTableAt(t, medalStart, events).find((r) => r.code === code)!;
  const a = at(from);
  const b = at(to);
  return { gold: b.gold - a.gold, silver: b.silver - a.silver, bronze: b.bronze - a.bronze };
}

// Top n rows, with India appended when it is outside them.
export function topWithIndia(table: MedalRow[], n = 10): MedalRow[] {
  const top = table.slice(0, n);
  const india = table.find((r) => r.code === "IND");
  return india && !top.includes(india) ? [...top, india] : top;
}

const TIERS = ["gold", "silver", "bronze"] as const;

// How far apart two rows are, in the tier that decides their order: "1 silver", "17 golds".
// "level" when they are tied on all three.
export function medalGap(a: Medal, b: Medal): string {
  for (const k of TIERS) {
    const n = Math.abs(a[k] - b[k]);
    if (n > 0) return `${n} ${k}${n > 1 ? "s" : ""}`;
  }
  return "level";
}

// The rows just above and just below a country in the table, for the "race" line.
export function neighbours(table: MedalRow[], code = "IND"): { above: MedalRow | null; below: MedalRow | null } {
  const i = table.findIndex((r) => r.code === code);
  if (i < 0) return { above: null, below: null };
  return { above: table[i - 1] ?? null, below: table[i + 1] ?? null };
}
