import { medalDelta, medalGap, neighbours, topWithIndia, type MedalRow } from "@/lib/medals";
import { REPLAY_START, formatIST } from "@/lib/replay";

const DELTA_WINDOW = 30 * 60_000;

const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return { n, s };
};
const deltaText = (d: { gold: number; silver: number; bronze: number }) =>
  [d.gold && `+${d.gold} G`, d.silver && `+${d.silver} S`, d.bronze && `+${d.bronze} B`].filter(Boolean).join(" · ");

// The India scoreboard: rank, medals, what India has won today, and the race with its neighbours.
export function IndiaStrip({ table, t }: { table: MedalRow[]; t: number }) {
  const india = table.find((r) => r.code === "IND")!;
  const rank = ordinal(india.rank);
  const today = deltaText(medalDelta("IND", REPLAY_START, t));
  const recent = deltaText(medalDelta("IND", t - DELTA_WINDOW, t));
  const { above, below } = neighbours(table);

  return (
    <section className="mx-5 mt-4 rounded-3xl bg-panel p-5" aria-label="India medals">
      <div className="flex items-start justify-between">
        <p className="text-xs font-semibold tracking-widest text-muted">INDIA · MEDAL TABLE</p>
        {recent && <p className="rounded-full bg-[#138808]/40 px-2 py-0.5 text-[11px] font-semibold text-green-200">{recent} in 30 min</p>}
      </div>
      <div className="mt-1 flex items-end justify-between">
        <p className="font-display text-8xl leading-[0.85] font-extrabold" aria-label={`Rank ${india.rank}`}>
          {rank.n}
          <span className="text-4xl text-muted">{rank.s}</span>
        </p>
        <div className="flex gap-4 text-center">
          <Count label="Gold" n={india.gold} bar="bg-gold" />
          <Count label="Silver" n={india.silver} bar="bg-silver" />
          <Count label="Bronze" n={india.bronze} bar="bg-bronze" />
        </div>
      </div>
      <div className="mt-4 space-y-1 border-t border-line pt-3 text-[13px]">
        <p className="font-semibold text-[#7EE29A]">{today ? `${today} today` : "No medals yet today"}</p>
        {above && (
          <p className="text-muted">
            <span className="text-white/85">{above.country}</span> {ordinal(above.rank).n}
            {ordinal(above.rank).s} · {medalGap(above, india) === "level" ? "level with India" : `${medalGap(above, india)} ahead`}
          </p>
        )}
        {below && (
          <p className="text-muted">
            <span className="text-white/85">{below.country}</span> {ordinal(below.rank).n}
            {ordinal(below.rank).s} · {medalGap(india, below) === "level" ? "level with India" : `${medalGap(india, below)} behind`}
          </p>
        )}
      </div>
    </section>
  );
}

function Count({ label, n, bar }: { label: string; n: number; bar: string }) {
  return (
    <div aria-label={`${n} ${label}`}>
      <p className="font-display text-4xl leading-none font-bold tabular-nums">{n}</p>
      <div className={`mt-1 h-1 rounded-full ${bar}`} />
      <p className="mt-1 text-[11px] text-muted">{label}</p>
    </div>
  );
}

export default function MedalTable({ table, t }: { table: MedalRow[]; t: number }) {
  const rows = topWithIndia(table);
  return (
    <section className="mx-5 mt-8" aria-label="Medal table">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-display text-xl font-bold tracking-wide">MEDAL TABLE</h2>
        <span className="text-xs text-muted">as of {formatIST(t)} IST</span>
      </div>
      <div className="overflow-hidden rounded-2xl bg-panel">
        <table className="w-full text-sm">
          <thead className="text-[11px] text-muted">
            <tr>
              <th className="w-10 py-2 pl-4 text-left font-medium">#</th>
              <th className="py-2 text-left font-medium">Nation</th>
              <th className="w-9 py-2 text-right font-medium" title="Gold">
                G
              </th>
              <th className="w-9 py-2 text-right font-medium" title="Silver">
                S
              </th>
              <th className="w-9 py-2 text-right font-medium" title="Bronze">
                B
              </th>
              <th className="w-12 py-2 pr-4 text-right font-medium">Tot</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((r, i) => {
              const india = r.code === "IND";
              const gap = i === 10; // India pinned below the top 10
              return (
                <tr
                  key={r.code}
                  className={`${india ? "bg-saffron/15 font-semibold text-white" : "text-white/85"} ${gap ? "border-t-2 border-dashed border-line" : "border-t border-line/60"}`}
                >
                  <td className="py-2 pl-4 font-display text-base font-bold">{r.rank}</td>
                  <td className="py-2">{r.country}</td>
                  <td className="py-2 text-right">{r.gold}</td>
                  <td className="py-2 text-right">{r.silver}</td>
                  <td className="py-2 text-right">{r.bronze}</td>
                  <td className="py-2 pr-4 text-right text-muted">{r.total}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
