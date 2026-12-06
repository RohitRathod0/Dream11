// Writes data/ai/{whats_needed,catch_up,rules}.json.
//
//   npm run precompute                 # fill missing or stale entries
//   npm run precompute -- --force      # regenerate everything
//   npm run precompute -- --only=rules # one file: whats_needed | catch_up | rules
//
// Needs GEMINI_API_KEY and/or GROQ_API_KEY in the environment (never in a file in the repo).
// Each entry stores a hash of its prompt; an entry is kept while the hash matches, so the script
// can be re-run after a failure or a rate limit and only redoes what is missing or changed.
// Invalid model output is retried once (lib/llm.ts), then the entry is skipped and logged.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { CatchUpFile, RulesFile, WhatsNeededFile, events, sports } from "../lib/schema";
import { AWAY_OPTIONS, bucketFor, catchUpContext, fallbackBullets, hasNews, steps } from "../lib/catchup";
import { catchUpTask, rulesTask, whatsNeededTask, type Task } from "../lib/prompts";
import { generateJson } from "../lib/llm";
import { formatIST } from "../lib/replay";

const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args.find((a) => a.startsWith("--only="))?.slice(7);
const delayMs = Number(process.env.PRECOMPUTE_DELAY_MS ?? 6500); // ~9 requests/min, under free-tier limits
const hasKey = Boolean(process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY);

const hash = (task: Task<unknown>) => createHash("sha256").update(JSON.stringify(task.prompt)).digest("hex").slice(0, 16);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const path = (name: string) => join(process.cwd(), "data", "ai", `${name}.json`);

type Entry = Record<string, unknown> & { hash: string };
type Job = { key: string; task: Task<object>; extra?: object; noCall?: object };

const stats = { kept: 0, generated: 0, static: 0, skipped: [] as string[] };
let calls = 0;

async function run(name: string, fileSchema: z.ZodType<{ entries: Record<string, Entry> }>, jobs: Job[]) {
  if (only && only !== name) return;
  const old = fileSchema.parse(JSON.parse(readFileSync(path(name), "utf8"))).entries;
  const byHash = new Map(Object.values(old).map((e) => [e.hash, e]));
  const out: Record<string, Entry> = {};
  const save = () => {
    const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(path(name), `${JSON.stringify(fileSchema.parse({ entries: sorted }), null, 2)}\n`);
  };

  for (const job of jobs) {
    const h = hash(job.task);
    const reuse = !force && (old[job.key]?.hash === h ? old[job.key] : byHash.get(h));
    if (reuse) {
      out[job.key] = { ...reuse, ...job.extra };
      stats.kept++;
      continue;
    }
    if (job.noCall) {
      out[job.key] = { ...job.noCall, provider: "none", model: "", hash: h, ...job.extra };
      byHash.set(h, out[job.key]);
      stats.static++;
      continue;
    }
    if (!hasKey) {
      stats.skipped.push(`${name}/${job.key} (no API key)`);
      continue;
    }
    if (calls++ > 0) await sleep(delayMs);
    try {
      const g = await generateJson(job.task.prompt, job.task.schema, { log: (m) => console.warn(`  ${m}`) });
      out[job.key] = { ...g.data, provider: g.provider, model: g.model, hash: h, ...job.extra };
      byHash.set(h, out[job.key]);
      stats.generated++;
      console.log(`${name}/${job.key}: ${g.provider}`);
      save(); // progress survives an interrupted run
    } catch (err) {
      stats.skipped.push(`${name}/${job.key} (${err instanceof Error ? err.message : err})`);
      console.warn(`${name}/${job.key}: SKIPPED`);
    }
  }
  save();
}

// F4: every snapshot of every featured event.
const whatsNeededJobs: Job[] = events
  .filter((e) => e.featured)
  .flatMap((e) => e.snapshots.map((_, i) => ({ key: `${e.id}:${i}`, task: whatsNeededTask(e, i) })));

// F5: every 30-minute step × every option. Windows with no India news need no model call.
const catchUpJobs: Job[] = steps().flatMap((t) =>
  AWAY_OPTIONS.map((o) => {
    const b = bucketFor(t, o.id);
    const ctx = catchUpContext(b.from, b.to);
    return {
      key: b.key,
      task: catchUpTask(ctx),
      extra: { from: formatIST(b.from), to: formatIST(b.to) },
      noCall: hasNews(ctx) ? undefined : { bullets: fallbackBullets(ctx) },
    };
  }),
);

// F6: one per sport in the replay.
const rulesJobs: Job[] = sports.map((s) => ({ key: s.id, task: rulesTask(s.id, events) }));

async function main() {
  await run("whats_needed", WhatsNeededFile as never, whatsNeededJobs);
  await run("rules", RulesFile as never, rulesJobs);
  await run("catch_up", CatchUpFile as never, catchUpJobs);

  console.log(`\nkept ${stats.kept}, generated ${stats.generated}, written without a model ${stats.static}, skipped ${stats.skipped.length}`);
  for (const s of stats.skipped) console.log(`  skipped ${s}`);
  if (stats.skipped.length) process.exitCode = 1;
}

main();
