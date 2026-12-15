"use client";

import { useEffect, useState } from "react";
import AskBox from "@/components/AskBox";
import CatchUpSheet from "@/components/CatchUpSheet";
import LiveView from "@/components/LiveView";
import MatchSheet from "@/components/MatchSheet";
import MedalTable, { IndiaStrip } from "@/components/MedalTable";
import NowNextFeed from "@/components/NowNextFeed";
import ReplayBar, { type Speed } from "@/components/ReplayBar";
import RulesSheet from "@/components/RulesSheet";
import { indiaFeed, medalMoments } from "@/lib/feed";
import { medalTableAt } from "@/lib/medals";
import { REPLAY_END, REPLAY_START, advance, viewAt } from "@/lib/replay";
import { events } from "@/lib/schema";

const TICK_MS = 250;
type Open = null | "catchup" | "ask" | { rules: string } | { match: string };

type Mode = "live" | "replay";

// Two modes: Live (India's cricket matches from a live feed) and the Asian Games replay.
export default function Home() {
  const [mode, setMode] = useState<Mode>("live");
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[430px] pb-32">
      <div className="flex gap-1 border-b border-line bg-ink px-5 py-2" role="tablist" aria-label="Mode">
        {(
          [
            ["live", "Live now"],
            ["replay", "Asian Games replay"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`h-9 flex-1 rounded-xl text-sm font-semibold ${mode === m ? "bg-panel text-white" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "live" ? <LiveView /> : <Replay />}
    </div>
  );
}

function Replay() {
  const [t, setT] = useState(REPLAY_START);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(60);
  const [open, setOpen] = useState<Open>(null);

  // The clock runs only while playing and before the end of the replay.
  const running = playing && t < REPLAY_END;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setT((prev) => advance(prev, speed, TICK_MS)), TICK_MS);
    return () => clearInterval(id);
  }, [running, speed]);

  const togglePlay = () => {
    if (running) return setPlaying(false);
    if (t >= REPLAY_END) setT(REPLAY_START); // replay again from the start
    setPlaying(true);
  };

  // Every view below is a pure function of the data and t.
  const table = medalTableAt(t);
  const feed = indiaFeed(t);
  // The open match is re-derived from t, so its details keep updating while the replay plays.
  const matchEvent = open && typeof open === "object" && "match" in open ? events.find((e) => e.id === open.match) : undefined;

  return (
    <>
      <ReplayBar t={t} playing={running} speed={speed} moments={medalMoments(feed)} onSeek={setT} onTogglePlay={togglePlay} onSpeed={setSpeed} />
      <main>
        <IndiaStrip table={table} t={t} />
        <NowNextFeed feed={feed} onRules={(sport) => setOpen({ rules: sport })} onOpen={(id) => setOpen({ match: id })} />
        <MedalTable table={table} t={t} />
        <p className="mx-5 mt-6 text-[11px] leading-relaxed text-muted">
          Replay of India&apos;s final day at the 20th Asian Games, Aichi-Nagoya 2026. Results appear only once each event has ended in replay time.
        </p>
      </main>

      <nav className="fixed bottom-0 left-1/2 z-30 flex w-full max-w-[430px] -translate-x-1/2 gap-2.5 border-t border-line bg-ink/95 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur" aria-label="AI help">
        <button onClick={() => setOpen("catchup")} className="h-12 flex-1 rounded-2xl border border-line bg-panel text-[15px] font-semibold">
          Catch me up
        </button>
        <button onClick={() => setOpen("ask")} className="h-12 flex-1 rounded-2xl bg-saffron text-[15px] font-semibold text-ink">
          Ask
        </button>
      </nav>

      {open === "catchup" && <CatchUpSheet t={t} onClose={() => setOpen(null)} />}
      {open === "ask" && <AskBox t={t} onClose={() => setOpen(null)} />}
      {open && typeof open === "object" && "rules" in open && <RulesSheet sport={open.rules} onClose={() => setOpen(null)} />}
      {matchEvent && <MatchSheet view={viewAt(matchEvent, t)} t={t} onRules={(sport) => setOpen({ rules: sport })} onClose={() => setOpen(null)} />}
    </>
  );
}
