"use client";

import { REPLAY_END, REPLAY_START, formatIST } from "@/lib/replay";

export const SPEEDS = [1, 10, 60] as const;
export type Speed = (typeof SPEEDS)[number];

type Props = {
  t: number;
  playing: boolean;
  speed: Speed;
  onSeek: (t: number) => void;
  onTogglePlay: () => void;
  onSpeed: (s: Speed) => void;
};

export default function ReplayBar({ t, playing, speed, onSeek, onTogglePlay, onSpeed }: Props) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b1220]/95 px-4 pb-3 pt-3 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-white/50">Replay · Sat 3 Oct 2026</p>
          <p className="font-mono text-2xl font-semibold tabular-nums" aria-live="polite">
            {formatIST(t)} <span className="text-sm font-normal text-white/50">IST</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onTogglePlay}
            className="h-10 w-10 rounded-full bg-[#FF9933] text-lg font-bold text-black"
            aria-label={playing ? "Pause replay" : "Play replay"}
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <div className="flex overflow-hidden rounded-full border border-white/15 text-xs" role="group" aria-label="Replay speed">
            {SPEEDS.map((s) => (
              <button
                key={s}
                onClick={() => onSpeed(s)}
                aria-pressed={speed === s}
                className={`px-2 py-1.5 ${speed === s ? "bg-white/15 text-white" : "text-white/60"}`}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>
      </div>
      <input
        type="range"
        min={REPLAY_START}
        max={REPLAY_END}
        step={60_000}
        value={t}
        onChange={(e) => onSeek(Number(e.target.value))}
        className="mt-3 w-full accent-[#FF9933]"
        aria-label="Replay time"
      />
      <div className="flex justify-between text-[10px] text-white/40">
        <span>{formatIST(REPLAY_START)}</span>
        <span>{formatIST(REPLAY_END)}</span>
      </div>
    </header>
  );
}
