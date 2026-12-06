"use client";

import type { MedalMoment } from "@/lib/feed";
import { REPLAY_END, REPLAY_START, formatIST } from "@/lib/replay";

export const SPEEDS = [1, 10, 60] as const;
export type Speed = (typeof SPEEDS)[number];

type Props = {
  t: number;
  playing: boolean;
  speed: Speed;
  moments: MedalMoment[];
  onSeek: (t: number) => void;
  onTogglePlay: () => void;
  onSpeed: (s: Speed) => void;
};

const SPAN = REPLAY_END - REPLAY_START;
const pct = (ms: number) => `${((ms - REPLAY_START) / SPAN) * 100}%`;
// Hour labels every 2 hours across the 05:00–19:00 window.
const HOURS = Array.from({ length: SPAN / 7_200_000 + 1 }, (_, i) => REPLAY_START + i * 7_200_000);
const MARKER = { gold: "bg-gold", silver: "bg-silver", bronze: "bg-bronze" } as const;

// Sticky header: the replay clock, play/speed controls and the day timeline. The timeline is the
// scrubber itself, with a marker at each moment India won a medal (only those already won by t).
export default function ReplayBar({ t, playing, speed, moments, onSeek, onTogglePlay, onSpeed }: Props) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ink/95 px-5 pt-3 backdrop-blur">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-xl font-extrabold tracking-wide whitespace-nowrap">
          TEAM INDIA <span className="text-saffron">LIVE</span>
        </p>
        <p className="font-display text-3xl font-bold whitespace-nowrap tabular-nums" aria-live="polite">
          {formatIST(t)}
          <span className="ml-1 text-sm font-semibold text-muted">IST</span>
        </p>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">Replay of Sat 3 Oct 2026</p>
        <div className="flex items-center gap-2">
          <button
            onClick={onTogglePlay}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-saffron text-ink"
            aria-label={playing ? "Pause replay" : "Play replay"}
          >
            {playing ? (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <rect x="2" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
                <rect x="8.5" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M3 1.5v11l9.5-5.5z" fill="currentColor" />
              </svg>
            )}
          </button>
          <div className="flex overflow-hidden rounded-full border border-line text-xs" role="group" aria-label="Replay speed">
            {SPEEDS.map((s) => (
              <button
                key={s}
                onClick={() => onSpeed(s)}
                aria-pressed={speed === s}
                className={`h-11 px-2 font-semibold ${speed === s ? "bg-panel text-white" : "text-muted"}`}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="relative mt-1 h-11">
        {/* Inset by half the thumb so markers line up with where the thumb sits. */}
        <div className="pointer-events-none absolute inset-x-[9px] top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" aria-hidden="true">
          <div className="h-full rounded-full bg-saffron/50" style={{ width: pct(t) }} />
          {moments.map((m) => (
            <span
              key={m.id}
              className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink ${MARKER[m.outcome]}`}
              style={{ left: pct(m.atMs) }}
            />
          ))}
        </div>
        <input
          type="range"
          min={REPLAY_START}
          max={REPLAY_END}
          step={60_000}
          value={t}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="scrubber absolute inset-0 w-full cursor-pointer"
          aria-label="Replay time"
          aria-valuetext={`${formatIST(t)} IST`}
        />
      </div>
      <div className="-mt-1 flex justify-between px-[3px] pb-2 text-[10px] tabular-nums text-muted" aria-hidden="true">
        {HOURS.map((h) => (
          <span key={h}>{formatIST(h).slice(0, 2)}</span>
        ))}
      </div>
    </header>
  );
}
