import type { EventView } from "@/lib/replay";
import { formatIST, toMs } from "@/lib/replay";
import { sports } from "@/lib/schema";
import WhatsNeeded from "./WhatsNeeded";

const sportName = (id: string) => sports.find((s) => s.id === id)?.name ?? id;
const OUTCOME: Record<string, string> = { gold: "🥇 Gold for India", silver: "🥈 Silver for India", bronze: "🥉 Bronze for India", none: "No medal for India" };

type Props = { view: EventView; onRules: (sport: string) => void; onOpen: (id: string) => void };

export default function EventCard({ view, onRules, onOpen }: Props) {
  // view.snapshots is already cut at t and in time order, so the last one is the latest known.
  const snapshot = view.snapshots.at(-1) ?? null;
  const live = view.status === "live";
  return (
    <article
      className={`relative rounded-xl border p-3 transition-colors hover:border-white/25 ${live ? "border-[#FF9933]/40 bg-white/[0.04]" : "border-white/10 bg-white/[0.02]"}`}
    >
      {/* The whole card opens match details; the rules button sits above this layer. */}
      <button onClick={() => onOpen(view.id)} className="absolute inset-0 rounded-xl" aria-label={`Details: ${view.name}`} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-white/50">
            {sportName(view.sport)} · {formatIST(toMs(view.startIST))}
            {view.status === "done" && `–${formatIST(toMs(view.endIST))}`} IST
          </p>
          <h3 className="font-semibold leading-snug">{view.name}</h3>
          <p className="truncate text-xs text-white/60">{view.indiaAthletes.join(", ")}</p>
          {view.venue && <p className="truncate text-xs text-white/40">📍 {view.venue.city}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {live && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase">Live</span>}
          <button
            onClick={() => onRules(view.sport)}
            className="relative z-10 h-7 w-7 rounded-full border border-white/20 text-sm text-white/70 hover:text-white"
            aria-label={`Rules of ${sportName(view.sport)}`}
          >
            ?
          </button>
          <span className="text-lg leading-none text-white/30" aria-hidden="true">
            ›
          </span>
        </div>
      </div>

      {live && snapshot && (
        <p className="mt-2 text-sm">
          <span className="text-white/50">
            {snapshot.timeApprox ? "by ~" : ""}
            {formatIST(toMs(snapshot.atIST))}:{" "}
          </span>
          {snapshot.summary}
        </p>
      )}
      {live && view.featured && <WhatsNeeded view={view} />}

      {view.status === "done" && view.indiaOutcome && (
        <div className="mt-2 text-sm">
          <p className="font-semibold">{OUTCOME[view.indiaOutcome]}</p>
          {view.resultSummary && <p className="mt-1 text-white/70">{view.resultSummary}</p>}
        </div>
      )}
    </article>
  );
}
