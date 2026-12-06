import type { IndiaFeed } from "@/lib/feed";
import { formatIST, toMs } from "@/lib/replay";
import EventCard from "./EventCard";

type Props = { feed: IndiaFeed; onRules: (sport: string) => void; onOpen: (id: string) => void };

function Heading({ children, count, live = false }: { children: string; count: number; live?: boolean }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold tracking-wide">
      {live && <span className="h-2 w-2 rounded-full bg-live" aria-hidden="true" />}
      {children}
      <span className="text-muted">· {count}</span>
    </h2>
  );
}

export default function NowNextFeed({ feed, onRules, onOpen }: Props) {
  const next = feed.next[0];
  const card = (v: IndiaFeed["live"][number]) => <EventCard key={v.id} view={v} onRules={onRules} onOpen={onOpen} />;
  return (
    <section className="mx-5 mt-7 space-y-7" aria-label="India now and next">
      <div>
        <Heading count={feed.live.length} live>
          LIVE NOW
        </Heading>
        {feed.live.length > 0 ? (
          <div className="space-y-2.5">{feed.live.map(card)}</div>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
            No India events live right now.
            {next ? ` Next up: ${next.name} at ${formatIST(toMs(next.startIST))} IST.` : " India's day is over."}
          </p>
        )}
      </div>

      {feed.next.length > 0 && (
        <div>
          <Heading count={feed.next.length}>NEXT UP</Heading>
          <div className="space-y-2.5">{feed.next.map(card)}</div>
        </div>
      )}

      {feed.done.length > 0 && (
        <div>
          <Heading count={feed.done.length}>RESULTS</Heading>
          <div className="space-y-2.5">{feed.done.map(card)}</div>
        </div>
      )}
    </section>
  );
}
