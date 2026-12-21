import Link from "next/link";
import { fmtDate } from "@/lib/format";
import type { Backtest, Health } from "@/lib/queries";

export function Tabs({
  items, current, hrefFor, scroll = false,
}: { items: { key: string; label: string }[]; current: string; hrefFor: (key: string) => string; scroll?: boolean }) {
  // scroll: one sideways-scrolling row on phones instead of many wrapped lines.
  const layout = scroll ? "nav-scroll -mx-4 flex-nowrap overflow-x-auto px-4 [&>a]:shrink-0 md:mx-0 md:flex-wrap md:px-0" : "flex-wrap";
  return (
    <div className={`flex gap-1 ${layout}`}>
      {items.map((i) => (
        <Link key={i.key} href={hrefFor(i.key)} className="tab" aria-current={i.key === current} scroll={false}>
          {i.label}
        </Link>
      ))}
    </div>
  );
}

export const RANGE_TABS = [
  { key: "1m", label: "1M" }, { key: "3m", label: "3M" }, { key: "6m", label: "6M" },
  { key: "1y", label: "1Y" }, { key: "all", label: "All" },
];

export function Stat({
  label, value, sub, tone = "",
}: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="card">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${tone}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-ink-2">{sub}</div>}
    </div>
  );
}

/** Data freshness as a compact box above a table. Neutral when current, warning-coloured when behind. */
export function DataHealth({ health }: { health: Health | null }) {
  return (
    <div className={health?.isFresh ? "notice notice-info" : "notice"} role="note">
      {!health ? (
        "No price data has been loaded yet."
      ) : (
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className={health.isFresh ? "tag tag-in" : "tag"}>
            {health.isFresh ? "Up to date" : `${health.businessDaysStale} business days behind`}
          </span>
          <span>Latest price sheet {fmtDate(health.latestStatementDate)}</span>
          <span>{health.fundsTracked} funds, {health.priceDatesTracked} price dates</span>
        </span>
      )}
    </div>
  );
}

export function ForecastWarning() {
  return (
    <div className="notice" role="note">
      <strong>This is an experimental statistical model, not a prediction you should rely on.</strong>{" "}
      It only looks at past price patterns. It knows nothing about markets, interest rates, fund decisions or
      news, and funds can and do fall outside the range shown. It is not financial advice and not a reason to
      buy, hold or sell anything.
    </div>
  );
}

export function BacktestTable({ backtests }: { backtests: Backtest[] }) {
  if (backtests.length === 0) return null;
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>Horizon</th><th className="num">Model error</th><th className="num">“No change” error</th>
            <th className="num">Outcomes inside range</th><th>Verdict</th>
          </tr>
        </thead>
        <tbody>
          {backtests.map((b) => {
            const tested = b.maeModel !== null && b.maeNaive !== null;
            return (
              <tr key={b.horizonDays}>
                <td>{b.horizonDays} days</td>
                <td className="num">{tested ? `${(b.maeModel! * 100).toFixed(2)}%` : "–"}</td>
                <td className="num">{tested ? `${(b.maeNaive! * 100).toFixed(2)}%` : "–"}</td>
                <td className="num">{b.coverage80 !== null ? `${(b.coverage80 * 100).toFixed(0)}% (target 80%)` : "–"}</td>
                <td className="text-ink-2">
                  {b.status === "skipped" ? `Not trained: ${b.reason}`
                    : !tested ? "Trained, but not enough history to test it yet"
                    : b.maeModel! < b.maeNaive! ? "Beat the simple baseline on unseen data"
                    : "Did not beat simply assuming no change"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
