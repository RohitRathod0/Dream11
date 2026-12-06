import type { EventView } from "@/lib/replay";
import { formatIST, toMs } from "@/lib/replay";
import { sports } from "@/lib/schema";
import WhatsNeeded from "./WhatsNeeded";

const sportName = (id: string) => sports.find((s) => s.id === id)?.name ?? id;
const hhmm = (iso: string) => formatIST(toMs(iso));
const city = (view: EventView) => view.venue?.city.split(",")[0];

const BADGE = {
  gold: { letter: "G", label: "Gold for India", className: "bg-gold text-ink" },
  silver: { letter: "S", label: "Silver for India", className: "bg-silver text-ink" },
  bronze: { letter: "B", label: "Bronze for India", className: "bg-bronze text-ink" },
  none: { letter: "–", label: "No medal for India", className: "bg-line text-muted" },
} as const;

type Props = { view: EventView; onRules: (sport: string) => void; onOpen: (id: string) => void };

// One India event. The whole card opens match details (a full-card button underneath);
// the rules button sits above that layer.
export default function EventCard({ view, onRules, onOpen }: Props) {
  // view.snapshots is already cut at t and in time order, so the last one is the latest known.
  const snapshot = view.snapshots.at(-1) ?? null;
  const live = view.status === "live";
  const opener = <button onClick={() => onOpen(view.id)} className="absolute inset-0 rounded-2xl" aria-label={`Details: ${view.name}`} />;
  const rules = (dark: boolean) => (
    <button
      onClick={() => onRules(view.sport)}
      className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${dark ? "border-ink/30 text-ink" : "border-line text-muted hover:text-white"}`}
      aria-label={`Rules of ${sportName(view.sport)}`}
    >
      ?
    </button>
  );

  // Headline live events: a broadcast-style banner card.
  if (live && view.featured) {
    return (
      <article className="relative overflow-hidden rounded-2xl bg-panel">
        {opener}
        <div className="flex items-center justify-between gap-2 bg-saffron px-4 py-1.5 text-ink">
          <p className="text-[11px] font-bold tracking-widest uppercase">
            {sportName(view.sport)}
            {city(view) && ` · ${city(view)}`}
          </p>
          {rules(true)}
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-display text-2xl leading-tight font-bold">{view.name}</h3>
            <span className="mt-1 shrink-0 rounded-md bg-live px-2 py-0.5 text-[10px] font-bold text-white">LIVE</span>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted">{view.indiaAthletes.join(", ")}</p>
          {snapshot ? (
            <p className="mt-3 text-sm text-white/90">
              <span className="font-display font-bold text-saffron">
                {snapshot.timeApprox ? "~" : ""}
                {hhmm(snapshot.atIST)}
              </span>{" "}
              {snapshot.summary}
            </p>
          ) : (
            <p className="mt-3 text-sm text-muted">Underway since {hhmm(view.startIST)} IST.</p>
          )}
          <WhatsNeeded view={view} />
        </div>
      </article>
    );
  }

  const outcome = view.status === "done" && view.indiaOutcome ? BADGE[view.indiaOutcome] : null;
  return (
    <article className="relative flex gap-3 rounded-2xl bg-panel p-4">
      {opener}
      {outcome && (
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-lg font-bold ${outcome.className}`}
          role="img"
          aria-label={outcome.label}
        >
          {outcome.letter}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {sportName(view.sport)} · {view.status === "done" ? `ended ${hhmm(view.endIST)}` : hhmm(view.startIST)}
          {city(view) && ` · ${city(view)}`}
        </p>
        <h3 className="mt-0.5 leading-snug font-semibold">{view.name}</h3>
        {view.status === "done" && view.resultSummary ? (
          <p className="mt-1 line-clamp-2 text-sm text-white/70">{view.resultSummary}</p>
        ) : (
          <p className="truncate text-xs text-muted">{view.indiaAthletes.join(", ")}</p>
        )}
        {live && snapshot && <p className="mt-1 text-sm text-white/80">{snapshot.summary}</p>}
        {live && !snapshot && <p className="mt-1 text-xs text-muted">No live scores · result when it ends</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        {live && <span className="rounded-md bg-live px-2 py-0.5 text-[10px] font-bold text-white">LIVE</span>}
        {rules(false)}
      </div>
    </article>
  );
}
