import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CompareChart } from "@/components/charts";
import { CompareForm } from "@/components/compare-form";
import { RANGE_TABS, Tabs } from "@/components/blocks";
import { fmtPct, fmtRatio, parseRange, rangeStart, toneClass } from "@/lib/format";
import { getDailySeries, getFunds, getLeaderboard } from "@/lib/queries";

export const metadata = { title: "Compare" };
const MAX_FUNDS = 6;

const WINDOWS = [
  { key: "1m", label: "1 month" }, { key: "3m", label: "3 months" }, { key: "6m", label: "6 months" },
  { key: "1y", label: "1 year" }, { key: "ytd", label: "This year" },
];

type SP = Record<string, string | string[] | undefined>;
const list = (v: SP[string]) => [v].flat().filter((x): x is string => typeof x === "string");

/** One tab for both: the leaderboard by default, the growth chart once funds are chosen. */
export default async function ComparePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const funds = await getFunds();
  const window = WINDOWS.some((w) => w.key === sp.window) ? (sp.window as string) : "3m";
  const categories = [...new Set(funds.map((f) => f.category))];
  const category = typeof sp.category === "string" && categories.includes(sp.category) ? sp.category : null;
  const selected = funds.filter((f) => list(sp.f).includes(f.fundKey)).slice(0, MAX_FUNDS);
  const board = (extra: Record<string, string | string[]> = {}) => {
    const q = new URLSearchParams({ window, ...(category ? { category } : {}) });
    for (const [k, v] of Object.entries(extra)) for (const x of [v].flat()) q.append(k, x);
    return `/compare?${q}`;
  };

  if (selected.length > 0) return <Comparison sp={sp} selected={selected} back={board({ pick: selected.map((f) => f.fundKey) })} />;

  const rows = await getLeaderboard(window, category);
  const picked = list(sp.pick);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl">Compare funds</h1>
        <p className="mt-2 max-w-[62ch] text-ink-2">
          Funds ranked by price return over a period. Tick the ones you want side by side and compare how 100
          rupees would have grown in each.
        </p>
      </header>
      <div className="space-y-2">
        <Tabs scroll items={WINDOWS} current={window} hrefFor={(k) => `/compare?window=${k}${category ? `&category=${encodeURIComponent(category)}` : ""}`} />
        <Tabs scroll
          items={[{ key: "all", label: "All categories" }, ...categories.map((c) => ({ key: c, label: c }))]}
          current={category ?? "all"}
          hrefFor={(k) => `/compare?window=${window}${k === "all" ? "" : `&category=${encodeURIComponent(k)}`}`}
        />
      </div>
      <CompareForm max={MAX_FUNDS} initial={picked.length} hidden={{ range: "1y", window, ...(category ? { category } : {}) }}>
        <div className="card overflow-x-auto p-0 sm:p-2">
          {rows.length === 0 ? (
            <p className="p-4 text-sm text-ink-2">
              No fund has a full {WINDOWS.find((w) => w.key === window)?.label} of price history yet, so there is
              nothing to rank for this period.
            </p>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th className="w-10"><span className="sr-only">Compare</span></th>
                  <th className="num">#</th><th className="min-w-48">Fund</th><th className="num">Return</th>
                  <th className="num">Volatility</th><th className="num">Risk-adjusted</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.fundKey} className="has-[:checked]:bg-brand-soft/60">
                    <td className="p-0!">
                      {/* The whole cell is the hit area (44 px), not just the box. */}
                      <label className="grid size-11 cursor-pointer place-items-center">
                        <input type="checkbox" name="f" value={r.fundKey} defaultChecked={picked.includes(r.fundKey)}
                          aria-label={`Compare ${r.fundName}`} className="size-6 cursor-pointer accent-[var(--brand)]" />
                      </label>
                    </td>
                    <td className="num text-muted-foreground">{category ? r.rankInCategory : r.rankOverall}</td>
                    <td>
                      <Link href={`/funds/${r.fundKey}`} className="hover:underline">{r.fundName}</Link>
                      <div className="text-xs text-muted-foreground">{r.category}</div>
                    </td>
                    <td className={`num ${toneClass(r.returnValue)}`}>{fmtPct(r.returnValue)}</td>
                    <td className="num">{r.volatility === null ? "–" : `${(r.volatility * 100).toFixed(1)}%`}</td>
                    <td className="num">{fmtRatio(r.sharpe)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </CompareForm>
      <p className="max-w-[75ch] text-xs text-ink-2">
        Ranked by price return over the period. A ranking of past returns says nothing about which fund will do
        best next, and comparing across categories mixes very different levels of risk.
      </p>
    </div>
  );
}

async function Comparison({
  sp, selected, back,
}: { sp: SP; selected: Awaited<ReturnType<typeof getFunds>>; back: string }) {
  const range = parseRange(sp.range);
  const keep = new URLSearchParams();
  for (const k of ["window", "category"]) if (typeof sp[k] === "string") keep.set(k, sp[k] as string);
  const qs = (r: string) =>
    `/compare?range=${r}${selected.map((f) => `&f=${encodeURIComponent(f.fundKey)}`).join("")}${keep.size ? `&${keep}` : ""}`;

  const latest = selected.map((f) => f.latestNavDate).sort().at(-1)!;
  const rows = await getDailySeries(selected.map((f) => f.fundKey), rangeStart(range, latest));
  // Rebase from the first date on which every selected fund has a price.
  const firstDates = selected.map((f) => rows.find((r) => r.fundKey === f.fundKey)?.date).filter(Boolean) as string[];
  const start = firstDates.length === selected.length ? firstDates.sort().at(-1)! : null;
  const series = !start ? [] : selected.map((f, i) => {
    const own = rows.filter((r) => r.fundKey === f.fundKey && r.date >= start);
    const base = own[0]?.nav ?? 1;
    return { key: f.fundKey, name: f.fundName, slot: i, points: own.map((r) => ({ date: r.date, value: (r.nav / base) * 100 })) };
  });

  return (
    <div className="space-y-6">
      <header>
        <Link href={back} className="inline-flex items-center gap-1.5 text-sm text-ink-2 no-underline hover:text-ink">
          <ArrowLeft aria-hidden className="size-4" /> Back to the leaderboard
        </Link>
        <h1 className="mt-3 text-3xl">Growth of 100, same starting point</h1>
      </header>
      <section className="card">
        <div className="mb-3 flex justify-end"><Tabs items={RANGE_TABS} current={range} hrefFor={qs} /></div>
        <CompareChart series={series} />
        {series.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Fund</th><th className="num">Ended at</th><th className="num">Change</th></tr></thead>
              <tbody>
                {series.map((s) => {
                  const end = s.points.at(-1)?.value ?? 100;
                  return (
                    <tr key={s.key}>
                      <td><Link href={`/funds/${s.key}`} className="hover:underline">{s.name}</Link></td>
                      <td className="num">{end.toFixed(1)}</td>
                      <td className={`num ${toneClass(end - 100)}`}>{fmtPct(end / 100 - 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 max-w-[75ch] text-xs text-ink-2">
          Each fund is set to 100 on the first day all of them have a price, so the lines show relative growth
          rather than unit prices. Price return only.
        </p>
      </section>
    </div>
  );
}
