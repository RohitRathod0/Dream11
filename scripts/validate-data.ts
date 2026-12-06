// Parses everything in data/ with Zod and checks the numbers add up.
// Run: npm run validate
import { aiRules, aiWhatsNeeded, events, games, medalFinal, medalStart, sports, type Medal, type Result } from "../lib/schema";

const errors: string[] = [];
const check = (ok: boolean, msg: string) => {
  if (!ok) errors.push(msg);
};
const ms = (iso: string) => new Date(iso).getTime();

// --- events ---
const ids = new Set<string>();
const sportIds = new Set(sports.map((s) => s.id));
const codes = new Set(medalFinal.table.map((m) => m.code));
const replayStart = ms(games.replayStartIST);
const replayEnd = ms(games.replayEndIST);

for (const e of events) {
  check(!ids.has(e.id), `duplicate event id ${e.id}`);
  ids.add(e.id);
  check(sportIds.has(e.sport), `${e.id}: unknown sport ${e.sport}`);
  check(ms(e.startIST) <= ms(e.endIST), `${e.id}: starts after it ends`);
  check(ms(e.endIST) > replayStart && ms(e.endIST) <= replayEnd, `${e.id}: ends outside the replay window`);
  check(!e.isMedalEvent || e.result !== null, `${e.id}: medal event without result`);
  for (const s of e.snapshots) {
    check(ms(s.atIST) >= ms(e.startIST) && ms(s.atIST) <= ms(e.endIST), `${e.id}: snapshot ${s.atIST} outside event`);
  }
  check(!e.featured || e.snapshots.length > 0, `${e.id}: featured but has no snapshots`);

  const isIndia = e.indiaAthletes.length > 0;
  check(isIndia === (e.indiaOutcome !== null), `${e.id}: indiaOutcome must be set iff India competes`);
  check(!isIndia || e.venue !== undefined, `${e.id}: India event without a venue`);
  check(!e.playerOfMatch || isIndia, `${e.id}: playerOfMatch is only recorded for India events`);
  if (e.result) {
    for (const c of [e.result.gold, e.result.silver, ...e.result.bronze]) check(codes.has(c), `${e.id}: unknown code ${c}`);
    if (isIndia) {
      const expected = e.result.gold === "IND" ? "gold" : e.result.silver === "IND" ? "silver" : e.result.bronze.includes("IND") ? "bronze" : "none";
      check(e.indiaOutcome === expected, `${e.id}: indiaOutcome ${e.indiaOutcome} but result says ${expected}`);
    }
  }
}
const featured = events.filter((e) => e.featured).length;
check(featured >= 5 && featured <= 7, `expected 5-7 featured events, got ${featured}`);

// --- precomputed AI text: every sport has a rules explainer, every featured update a "What's needed" line.
// Without these the app shows "not available yet" (fill them with `npm run precompute`).
for (const s of sports) check(s.id in aiRules, `rules explainer missing for ${s.id} (run npm run precompute)`);
for (const e of events.filter((x) => x.featured)) {
  e.snapshots.forEach((_, i) => check(`${e.id}:${i}` in aiWhatsNeeded, `whats_needed missing for ${e.id}:${i} (run npm run precompute)`));
}

// --- medal totals: start + window + after-window = final ---
const add = (t: Map<string, Medal>, r: Result) => {
  t.get(r.gold)!.gold++;
  t.get(r.silver)!.silver++;
  for (const b of r.bronze) t.get(b)!.bronze++;
};
const totals = new Map(medalStart.map((m) => [m.code, { ...m }]));
check(totals.size === medalFinal.table.length, "medal_start and medal_final list different countries");
const windowResults = events.flatMap((e) => (e.result ? [e.result] : []));
windowResults.forEach((r) => add(totals, r));
const india = { ...totals.get("IND")! };
medalFinal.afterWindow.forEach((a) => add(totals, a.result));

for (const f of medalFinal.table) {
  const t = totals.get(f.code);
  check(
    !!t && t.gold === f.gold && t.silver === f.silver && t.bronze === f.bronze,
    `${f.code}: start + window + after-window = ${t?.gold}/${t?.silver}/${t?.bronze}, final is ${f.gold}/${f.silver}/${f.bronze}`,
  );
}
check(india.gold === 21 && india.silver === 27 && india.bronze === 37, `India start + window = ${india.gold}/${india.silver}/${india.bronze}, expected 21/27/37`);

const indiaStart = medalStart.find((m) => m.code === "IND")!;
const windowIndia = { gold: india.gold - indiaStart.gold, silver: india.silver - indiaStart.silver, bronze: india.bronze - indiaStart.bronze };
check(windowIndia.gold === 5 && windowIndia.silver === 2 && windowIndia.bronze === 2, `India window medals ${JSON.stringify(windowIndia)}, expected 5/2/2`);

for (const e of events) {
  check(e.endSource !== "placeholder" || e.endIST === games.replayEndIST, `${e.id}: placeholder end must equal replay end`);
  for (const s of e.snapshots) {
    const approx = e.sport === "archery" || e.sport === "wrestling";
    check(s.timeApprox === approx, `${e.id}: snapshot ${s.atIST} timeApprox should be ${approx}`);
  }
}

// --- top-10 order at replay start (gold, then silver, then bronze) ---
const top10 = [...medalStart]
  .sort((a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze)
  .slice(0, 10)
  .map((m) => m.code);

// --- report ---
const bySource: Record<string, number> = {};
events.forEach((e) => (bySource[e.endSource] = (bySource[e.endSource] ?? 0) + 1));
console.log(`events: ${events.length} (${events.filter((e) => e.indiaAthletes.length).length} with India, ${featured} featured)`);
console.log(`end times by source: ${JSON.stringify(bySource)} (placeholder: ${bySource.placeholder ?? 0})`);
console.log(`start top 10: ${top10.join(" ")}`);
console.log(`sports: ${sports.length}, countries: ${medalStart.length}`);
console.log(`India: start ${indiaStart.gold}/${indiaStart.silver}/${indiaStart.bronze} + window ${windowIndia.gold}/${windowIndia.silver}/${windowIndia.bronze} = ${india.gold}/${india.silver}/${india.bronze}`);

if (errors.length) {
  console.error(`\nFAILED (${errors.length}):\n- ` + errors.join("\n- "));
  process.exit(1);
}
console.log("\nOK: all data valid");
