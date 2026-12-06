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
