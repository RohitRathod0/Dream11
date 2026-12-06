"use client";

import { sports } from "@/lib/schema";
import Sheet from "./Sheet";

// F6 "Rules in 30s". Phase 3 placeholder: the precomputed explainer arrives in Phase 4.
export default function RulesSheet({ sport, onClose }: { sport: string; onClose: () => void }) {
  const name = sports.find((s) => s.id === sport)?.name ?? sport;
  return (
    <Sheet title={`${name}: rules in 30s`} onClose={onClose}>
      <div className="space-y-2" aria-busy="true">
        <div className="h-3 w-11/12 animate-pulse rounded bg-white/10" />
        <div className="h-3 w-10/12 animate-pulse rounded bg-white/10" />
        <div className="h-3 w-8/12 animate-pulse rounded bg-white/10" />
      </div>
      <p className="mt-3 text-xs text-white/50">AI rules explainer coming soon.</p>
    </Sheet>
  );
}
