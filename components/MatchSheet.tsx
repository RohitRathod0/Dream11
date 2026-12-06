"use client";

import type { EventView } from "@/lib/replay";
import { formatIST, toMs } from "@/lib/replay";
import { medalFinal, sports } from "@/lib/schema";
import Sheet from "./Sheet";
import WhatsNeeded from "./WhatsNeeded";

const sportName = (id: string) => sports.find((s) => s.id === id)?.name ?? id;
const countries = new Map(medalFinal.table.map((m) => [m.code, m.country]));
const country = (code: string) => countries.get(code) ?? code;
const hhmm = (iso: string) => formatIST(toMs(iso));

const STATUS = {
  live: { label: "Live", className: "bg-red-600 text-white" },
  upcoming: { label: "Upcoming", className: "bg-white/10 text-white/80" },
  done: { label: "Final", className: "bg-[#138808] text-white" },
} as const;

const OUTCOME: Record<string, string> = { gold: "🥇 Gold for India", silver: "🥈 Silver for India", bronze: "🥉 Bronze for India", none: "No medal for India" };

const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");

// The sources behind what this sheet shows: the first URL from each site, labelled by its host.
function sourceLinks(view: EventView): string[] {
  const all = [view.venue?.source, view.playerOfMatch?.source, view.source, ...view.snapshots.map((s) => s.source)];
  const byHost = new Map<string, string>();
  for (const u of all.flatMap((s) => (s ? s.split(" ; ") : []))) if (!byHost.has(host(u))) byHost.set(host(u), u);
  return [...byHost.values()];
}

// Match details for one India event as known at replay time t: where it is played, when, who is
// playing for India, the updates so far, and, once it has ended, the podium and Player of the Match.
export default function MatchSheet({ view, onRules, onClose }: { view: EventView; onRules: (sport: string) => void; onClose: () => void }) {
  const status = STATUS[view.status];
  const when =
    view.status === "upcoming"
      ? `Starts ${hhmm(view.startIST)} IST`
      : view.status === "live"
        ? `Started ${hhmm(view.startIST)} IST`
        : `${hhmm(view.startIST)}–${hhmm(view.endIST)} IST`;

  return (
    <Sheet title={view.name} onClose={onClose}>
      <div className="-mt-2 mb-4 flex items-center gap-2 text-[11px] uppercase tracking-wider text-white/50">
        <span>{sportName(view.sport)}</span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${status.className}`}>{status.label}</span>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
        {view.venue && (
          <>
            <dt className="text-white/50">Venue</dt>
            <dd>
              <span className="font-medium">{view.venue.name}</span>
              <span className="block text-xs text-white/60">{view.venue.city}, Japan</span>
            </dd>
          </>
        )}
        <dt className="text-white/50">Time</dt>
        <dd>{when} · Sat 3 Oct</dd>
        <dt className="text-white/50">India</dt>
        <dd>{view.indiaAthletes.join(", ")}</dd>
      </dl>

      {view.status === "done" && view.indiaOutcome && (
        <section className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-3" aria-label="Result">
          <p className="font-semibold">{OUTCOME[view.indiaOutcome]}</p>
          {view.resultSummary && <p className="mt-1 text-sm text-white/75">{view.resultSummary}</p>}
          {view.result && (
            <ol className="mt-3 space-y-1 text-sm" aria-label="Podium">
              <li>🥇 {country(view.result.gold)}</li>
              <li>🥈 {country(view.result.silver)}</li>
              {view.result.bronze.map((b) => (
                <li key={b}>🥉 {country(b)}</li>
              ))}
            </ol>
          )}
        </section>
      )}

      {view.playerOfMatch && (
        <section className="mt-3 rounded-xl border border-[#FF9933]/30 bg-[#FF9933]/[0.08] p-3" aria-label="Player of the Match">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FF9933]">Player of the Match</p>
          <p className="mt-0.5 font-semibold">{view.playerOfMatch.name}</p>
          <p className="text-sm text-white/75">{view.playerOfMatch.reason}</p>
        </section>
      )}

      {view.status === "live" && view.featured && <WhatsNeeded view={view} />}

      {view.snapshots.length > 0 && (
        <section className="mt-4" aria-label="Updates so far">
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/60">Updates</h3>
          <ol className="space-y-2 border-l border-white/15 pl-3 text-sm">
            {[...view.snapshots].reverse().map((s) => (
              <li key={s.atIST}>
                <span className="font-mono text-xs text-white/50">
                  {s.timeApprox ? "~" : ""}
                  {hhmm(s.atIST)}
                </span>{" "}
                <span className="text-white/85">{s.summary}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <button onClick={() => onRules(view.sport)} className="mt-4 w-full rounded-lg border border-white/15 py-2 text-sm text-white/80 hover:border-[#FF9933]/60">
        {sportName(view.sport)}: rules in 30s
      </button>

      <p className="mt-3 text-[11px] leading-relaxed text-white/40">
        Sources:{" "}
        {sourceLinks(view).map((u, i) => (
          <span key={u}>
            {i > 0 && " · "}
            <a href={u} target="_blank" rel="noreferrer" className="underline decoration-white/20 hover:text-white/70">
              {host(u)}
            </a>
          </span>
        ))}
      </p>
    </Sheet>
  );
}
