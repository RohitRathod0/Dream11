"use client";

import { useState } from "react";
import Sheet from "./Sheet";

export const AWAY_OPTIONS = [
  { id: "1h", label: "Away 1h" },
  { id: "3h", label: "Away 3h" },
  { id: "6h", label: "Away 6h" },
  { id: "morning", label: "Since morning" },
] as const;

// F5 "Catch me up". Phase 3 placeholder: the precomputed summaries arrive in Phase 4.
export default function CatchUpSheet({ onClose }: { onClose: () => void }) {
  const [option, setOption] = useState<string>("1h");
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
      <div className="space-y-2" aria-busy="true">
        {[11, 9, 10, 7].map((w, i) => (
          <div key={i} className="h-3 animate-pulse rounded bg-white/10" style={{ width: `${w * 8}%` }} />
        ))}
      </div>
      <p className="mt-3 text-xs text-white/50">AI catch-up summary coming soon.</p>
    </Sheet>
  );
}
