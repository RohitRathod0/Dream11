"use client";

import { aiRules, sports } from "@/lib/schema";
import Sheet from "./Sheet";

// F6 "Rules in 30s": precomputed explainer for the sport.
export default function RulesSheet({ sport, onClose }: { sport: string; onClose: () => void }) {
  const name = sports.find((s) => s.id === sport)?.name ?? sport;
  const rules = aiRules[sport];
  return (
    <Sheet title={`${name}: rules in 30s`} onClose={onClose}>
      {rules ? (
        <dl className="space-y-3 text-sm">
          {(
            [
              ["What wins", rules.wins],
              ["Scoring", rules.scoring],
              ["Watch for", rules.watch],
            ] as const
          ).map(([label, text]) => (
            <div key={label}>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#FF9933]">{label}</dt>
              <dd className="mt-0.5 text-white/85">{text}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-white/60">The explainer for this sport isn&apos;t available yet.</p>
      )}
      <p className="mt-4 text-[11px] text-white/40">AI-generated explainer, general rules only.</p>
    </Sheet>
  );
}
