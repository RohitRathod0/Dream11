"use client";

import { useState } from "react";
import { AWAY_OPTIONS, bucketFor, catchUpContext, deltaLine, fallbackBullets, type AwayOption } from "@/lib/catchup";
import { aiCatchUp } from "@/lib/schema";
import Sheet from "./Sheet";

// F5 "Catch me up". The summary covers the window up to the last 30-minute step at or before t,
// so it never mentions anything after t. The delta line is computed from the same window.
export default function CatchUpSheet({ t, onClose }: { t: number; onClose: () => void }) {
  const [option, setOption] = useState<AwayOption>("1h");
  const bucket = bucketFor(t, option);
  const ctx = catchUpContext(bucket.from, bucket.to);
  const entry = aiCatchUp[bucket.key];
  const bullets = entry?.bullets ?? fallbackBullets(ctx);
  const ai = entry && entry.provider !== "none";

  return (
    <Sheet title="Catch me up" onClose={onClose}>
      <div className="mb-3 flex flex-wrap gap-2" role="radiogroup" aria-label="How long were you away?">
        {AWAY_OPTIONS.map((o) => (
          <button
            key={o.id}
            role="radio"
            aria-checked={option === o.id}
            onClick={() => setOption(o.id)}
            className={`rounded-full border px-3 py-1 text-sm ${option === o.id ? "border-[#FF9933] bg-[#FF9933]/20" : "border-white/15 text-white/70"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-white/50">
        India, {ctx.window.from}–{ctx.window.to} IST
      </p>
      <p className="mt-1 text-lg font-bold" aria-label="India medals in this window">
        {deltaLine(ctx.delta)}
      </p>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-white/85">
        {bullets.map((b, i) => (
          <li key={i}>{b}</li>
        ))}
      </ul>
      <p className="mt-4 text-[11px] text-white/40">
        {ai ? "AI summary from the app's data." : "Summary from the app's data."} Updated every 30 replay minutes.
      </p>
    </Sheet>
  );
}
