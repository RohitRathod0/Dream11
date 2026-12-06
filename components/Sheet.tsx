"use client";

import { useEffect } from "react";

// Bottom sheet used by Match details, Rules, Catch me up and Ask. Closes on backdrop tap or Escape.
export default function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative max-h-[85dvh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl border-t border-line bg-panel px-5 pt-3 pb-8 shadow-2xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        <div className="mb-3 flex items-start justify-between gap-2">
          <h2 className="font-display text-2xl leading-tight font-bold">{title}</h2>
          <button onClick={onClose} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-muted hover:text-white" aria-label="Close sheet">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
