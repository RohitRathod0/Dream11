import { medalDelta, topWithIndia, type MedalRow } from "@/lib/medals";
import { formatIST } from "@/lib/replay";

const DELTA_WINDOW = 30 * 60_000;

// "India strip": rank and medals, with a badge for medals won in the last 30 replay minutes.
export function IndiaStrip({ table, t }: { table: MedalRow[]; t: number }) {
  const india = table.find((r) => r.code === "IND")!;
  const d = medalDelta("IND", t - DELTA_WINDOW, t);
  const parts = [d.gold && `+${d.gold} G`, d.silver && `+${d.silver} S`, d.bronze && `+${d.bronze} B`].filter(Boolean);
  return (
    <section className="mx-4 mt-4 rounded-xl border border-[#FF9933]/30 bg-gradient-to-r from-[#FF9933]/10 via-transparent to-[#138808]/10 p-3" aria-label="India medals">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-white/60">India · rank</p>
          <p className="text-3xl font-bold">#{india.rank}</p>
        </div>
        <div className="flex gap-3 text-center text-sm">
          <Count label="Gold" emoji="🥇" n={india.gold} />
          <Count label="Silver" emoji="🥈" n={india.silver} />
          <Count label="Bronze" emoji="🥉" n={india.bronze} />
        </div>
      </div>
      {parts.length > 0 && (
        <p className="mt-2 inline-block rounded-full bg-[#138808]/30 px-2 py-0.5 text-xs font-medium text-green-200">
          {parts.join(", ")} in the last 30 min
        </p>
      )}
    </section>
  );
}

function Count({ label, emoji, n }: { label: string; emoji: string; n: number }) {
  return (
    <div aria-label={`${n} ${label}`}>
      <div>{emoji}</div>
      <div className="font-mono text-lg font-semibold tabular-nums">{n}</div>
    </div>
  );
}

export default function MedalTable({ table, t }: { table: MedalRow[]; t: number }) {
  const rows = topWithIndia(table);
  return (
    <section className="mx-4 mt-6" aria-label="Medal table">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-white/70">Medal table</h2>
        <span className="text-xs text-white/40">as of {formatIST(t)} IST</span>
      </div>
      <table className="w-full text-sm">
        <thead className="text-xs text-white/50">
          <tr>
            <th className="w-8 py-1 text-left font-normal">#</th>
            <th className="py-1 text-left font-normal">Nation</th>
            <th className="w-9 py-1 text-right font-normal" title="Gold">G</th>
            <th className="w-9 py-1 text-right font-normal" title="Silver">S</th>
            <th className="w-9 py-1 text-right font-normal" title="Bronze">B</th>
            <th className="w-10 py-1 text-right font-normal">Tot</th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {rows.map((r, i) => {
            const india = r.code === "IND";
            const gap = i === 10; // India pinned below the top 10
            return (
              <tr key={r.code} className={`${india ? "bg-[#FF9933]/15 font-semibold" : ""} ${gap ? "border-t-2 border-dashed border-white/20" : "border-t border-white/5"}`}>
                <td className="py-1.5 pl-1">{r.rank}</td>
                <td className="py-1.5 font-sans">{r.country}</td>
                <td className="py-1.5 text-right">{r.gold}</td>
                <td className="py-1.5 text-right">{r.silver}</td>
                <td className="py-1.5 text-right">{r.bronze}</td>
                <td className="py-1.5 pr-1 text-right text-white/60">{r.total}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
