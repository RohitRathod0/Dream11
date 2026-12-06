import type { EventView } from "@/lib/replay";
import { aiWhatsNeeded } from "@/lib/schema";

// F4 "What's needed": the precomputed line for the latest snapshot visible at t.
// view.snapshots is already cut at t, so the key can never point at a later snapshot.
export default function WhatsNeeded({ view }: { view: EventView }) {
  const i = view.snapshots.length - 1;
  const entry = i >= 0 ? aiWhatsNeeded[`${view.id}:${i}`] : undefined;
  if (!entry) return null;
  return (
    <div className="mt-2 rounded-lg border border-[#FF9933]/25 bg-[#FF9933]/[0.06] p-2 text-sm">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FF9933]">What&apos;s needed · AI</p>
      <p className="mt-0.5 text-white/85">{entry.text}</p>
    </div>
  );
}
