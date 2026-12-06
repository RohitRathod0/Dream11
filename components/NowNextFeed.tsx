import type { IndiaFeed } from "@/lib/feed";
import { formatIST, toMs } from "@/lib/replay";
import EventCard from "./EventCard";

type Props = { feed: IndiaFeed; onRules: (sport: string) => void; onOpen: (id: string) => void };

export default function NowNextFeed({ feed, onRules, onOpen }: Props) {
  const next = feed.next[0];
  return (
    <section className="mx-4 mt-6 space-y-5" aria-label="India now and next">
      <div>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-white/70">Live now</h2>
        {feed.live.length > 0 ? (
          <div className="space-y-2">{feed.live.map((v) => <EventCard key={v.id} view={v} onRules={onRules} onOpen={onOpen} />)}</div>
        ) : (
          <p className="rounded-xl border border-dashed border-white/15 p-3 text-sm text-white/60">
            No India events live right now.
            {next ? ` Next up: ${next.name} at ${formatIST(toMs(next.startIST))} IST.` : " India's day is over."}
          </p>
        )}
      </div>

      {feed.next.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-white/70">Next up</h2>
          <div className="space-y-2">{feed.next.map((v) => <EventCard key={v.id} view={v} onRules={onRules} onOpen={onOpen} />)}</div>
        </div>
      )}

      {feed.done.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-white/70">Results</h2>
          <div className="space-y-2">{feed.done.map((v) => <EventCard key={v.id} view={v} onRules={onRules} onOpen={onOpen} />)}</div>
        </div>
      )}
    </section>
  );
}
