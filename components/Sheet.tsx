"use client";

import { useEffect } from "react";

// Bottom sheet used by Rules, Catch me up and Ask. Closes on backdrop tap or Escape.
export default function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-[430px] rounded-t-2xl border-t border-white/10 bg-[#111827] p-4 pb-8 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-full px-2 text-xl leading-none text-white/60 hover:text-white" aria-label="Close sheet">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
