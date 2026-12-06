"use client";

import Sheet from "./Sheet";

// F7 Ask box. Phase 3 placeholder: the live answer arrives in Phase 5.
export default function AskBox({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Ask about India's Games" onClose={onClose}>
      <input
        disabled
        maxLength={200}
        placeholder="e.g. What does India need to finish 4th?"
        className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm placeholder:text-white/40 disabled:opacity-60"
        aria-label="Your question"
      />
      <p className="mt-3 text-xs text-white/50">The Ask box is coming soon.</p>
    </Sheet>
  );
}
