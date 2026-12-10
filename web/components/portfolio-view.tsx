"use client";

import Link from "next/link";
import { useState } from "react";
import { BacktestTable, DataHealth, ForecastWarning, RANGE_TABS, Stat } from "@/components/blocks";
import { PortfolioChart } from "@/components/charts";
import { TransactionForm, type FundOption } from "@/components/transaction-form";
import { deleteTransaction } from "@/lib/actions";
import { fmtDate, fmtPct, fmtPkr, fmtPrice, fmtUnits, rangeStart, toneClass, type RangeKey } from "@/lib/format";
import type { Health } from "@/lib/queries";
import type { LocalTxn, PortfolioData } from "@/lib/portfolio-types";
import { xirr } from "@/lib/xirr";

export type { PortfolioData };

/** account: stored in the database. browser / memory: held client-side and priced on request. */
export type Mode = "account" | "browser" | "memory";

export function PortfolioView({
  data, funds, today, mode, onAdd, onDelete, banner, health,
}: {
  data: PortfolioData; funds: FundOption[]; today: string; mode: Mode;
  onAdd?: (t: LocalTxn) => void; onDelete?: (id: string) => void; banner?: React.ReactNode; health?: Health | null;
}) {
  const [range, setRange] = useState<RangeKey>("all");
  const { holdings, series, txns, forecasts, backtests } = data;
  const held = holdings.filter((h) => h.unitsHeld > 0);

  const invested = holdings.reduce((s, h) => s + h.invested, 0);
  const withdrawn = holdings.reduce((s, h) => s + h.withdrawn, 0);
  const value = holdings.reduce((s, h) => s + h.currentValue, 0);
  const gain = value + withdrawn - invested;
  const latestDate = series.at(-1)?.date ?? null;
  const priced = txns.filter((t) => t.units !== null);
  const annual = latestDate
    ? xirr([
        ...priced.map((t) => ({ date: t.date, amount: t.type === "buy" ? -t.amount : t.amount })),
        { date: latestDate, amount: value },
      ])
    : null;
  const approx = txns.some((t) => t.isApproximate);
  const shown = latestDate ? series.filter((p) => p.date >= rangeStart(range, latestDate)) : [];

  // Portfolio-level projection: units held x each fund's forecast range.
  const horizons = [...new Set(forecasts.map((f) => f.horizonDays))].sort((a, b) => a - b);
  const projection = horizons.map((h) => {
    let low = 0, mid = 0, high = 0, covered = 0;
    for (const holding of held) {
      const f = forecasts.find((x) => x.fundKey === holding.fundKey && x.horizonDays === h);
      if (!f) continue;
      const scale = holding.latestPrice / f.navAsOf; // forecasts are on NAV; value uses the sell price
      low += holding.unitsHeld * f.p10 * scale;
      mid += holding.unitsHeld * f.p50 * scale;
      high += holding.unitsHeld * f.p90 * scale;
      covered += holding.currentValue;
    }
    return { h, low, mid, high, covered };
  }).filter((p) => p.covered > 0);

  const where = {
    account: "Saved to your account.",
    browser: "Saved in this browser only. Sign in to keep them across devices.",
    memory: "Not saved: these disappear when you close or reload the page.",
  }[mode];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl">My portfolio</h1>
          {txns.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{where}</p>}
        </div>
      </div>
      {health !== undefined && <DataHealth health={health} />}
      {banner}

      {txns.length === 0 ? (
        <div className="well p-6 text-ink-2">
          <p className="font-semibold text-ink">Nothing here yet.</p>
          <p className="mt-1">Add your first investment below: the fund, the date and the amount you put in.{mode === "account" ? "" : " No account needed."}</p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Current value" value={fmtPkr(value)} sub={latestDate ? `as of ${fmtDate(latestDate)}` : undefined} />
            <Stat label="Total invested" value={fmtPkr(invested)} sub={withdrawn > 0 ? `${fmtPkr(withdrawn)} withdrawn` : undefined} />
            <Stat label="Gain or loss" value={fmtPkr(gain)} tone={toneClass(gain)}
              sub={invested > 0 ? `${fmtPct(gain / invested)} on money invested` : undefined} />
            <Stat label="Annual return (XIRR)" value={fmtPct(annual)} tone={toneClass(annual)}
              sub={annual === null ? "Needs at least 30 days of history" : "Money-weighted, per year"} />
          </div>

          {approx && (
            <p className="notice">
              Some unit counts are estimates because no price was available near the date you invested. For an
              exact figure, delete that entry and add it again with the units shown on your account statement.
            </p>
          )}

          <section className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg">Value over time</h2>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Range">
                {RANGE_TABS.map((t) => (
                  <button key={t.key} type="button" className="tab" aria-current={t.key === range}
                    onClick={() => setRange(t.key as RangeKey)}>{t.label}</button>
                ))}
              </div>
            </div>
            <PortfolioChart points={shown} />
          </section>

          <section>
            <h2 className="mb-3 text-lg">Holdings</h2>
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Fund</th><th className="num">Units</th><th className="num">Price (Rs)</th>
                    <th className="num">Invested</th><th className="num">Value</th>
                    <th className="num">Gain or loss</th><th className="num">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {holdings.map((h) => {
                    const pct = h.invested > 0 ? h.gain / h.invested : null;
                    return (
                      <tr key={h.fundKey}>
                        <td>
                          <Link href={`/funds/${h.fundKey}`} className="font-semibold no-underline hover:underline">{h.fundName}</Link>
                          <div className="text-xs text-muted-foreground">{h.category}</div>
                        </td>
                        <td className="num">{fmtUnits(h.unitsHeld)}{h.hasApproximateUnits ? " ≈" : ""}</td>
                        <td className="num">{fmtPrice(h.latestPrice)}</td>
                        <td className="num">{fmtPkr(h.invested)}</td>
                        <td className="num">{fmtPkr(h.currentValue)}</td>
                        <td className={`num ${toneClass(h.gain)}`}>{fmtPkr(h.gain)} ({fmtPct(pct, 1)})</td>
                        <td className="num">{value > 0 ? `${((h.currentValue / value) * 100).toFixed(0)}%` : "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card space-y-4">
            <h2 className="text-lg">Experimental forecast</h2>
            <ForecastWarning />
            {projection.length === 0 ? (
              <p className="text-sm text-ink-2">
                No forecast is available for your holdings yet. The model only runs once a fund has enough
                real daily price history, rather than guessing from a handful of data points.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>In about</th><th className="num">Lower end</th><th className="num">Middle</th>
                        <th className="num">Upper end</th><th className="num">Holdings covered</th>
                      </tr>
                    </thead>
                    <tbody>
                      {projection.map((p) => (
                        <tr key={p.h}>
                          <td>{p.h} days</td>
                          <td className="num">{fmtPkr(p.low)}</td>
                          <td className="num">{fmtPkr(p.mid)}</td>
                          <td className="num">{fmtPkr(p.high)}</td>
                          <td className="num">{value > 0 ? `${((p.covered / value) * 100).toFixed(0)}%` : "–"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-ink-2">
                  Model range for the holdings it covers, assuming no further deposits or withdrawals. The lower
                  and upper ends add up each fund&apos;s own range, which assumes all funds have a bad (or good)
                  stretch together, so the true spread is usually narrower.
                </p>
                <h3 className="text-sm">How the model did on data it had not seen</h3>
                <BacktestTable backtests={backtests} />
              </>
            )}
          </section>
        </>
      )}

      <section className="well p-5">
        <h2 className="mb-4 text-lg">Add an investment or withdrawal</h2>
        <TransactionForm funds={funds} today={today} mode={mode} onAdd={onAdd} />
        <p className="mt-3 text-xs text-ink-2">
          Units are worked out from the fund&apos;s price on that date (offer price for buys, repurchase price
          for sells). If you know the exact units from your statement, enter them and they will be used instead.
        </p>
      </section>

      {txns.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg">Transactions</h2>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th><th>Fund</th><th>Type</th><th className="num">Amount</th>
                  <th className="num">Price used</th><th className="num">Units</th><th>Note</th><th />
                </tr>
              </thead>
              <tbody>
                {txns.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap">{fmtDate(t.date)}</td>
                    <td>{t.fundName}</td>
                    <td>{t.type === "buy" ? "Invested" : "Withdrew"}</td>
                    <td className="num">{fmtPkr(t.amount)}</td>
                    <td className="num">
                      {t.unitsAreExact ? "–" : fmtPrice(t.price)}
                      {!t.unitsAreExact && t.priceDate && t.priceDate !== t.date && (
                        <div className="text-xs text-muted-foreground">price of {fmtDate(t.priceDate)}</div>
                      )}
                    </td>
                    <td className="num">
                      {fmtUnits(t.units)}
                      <div className="text-xs text-muted-foreground">
                        {t.unitsAreExact ? "as entered" : t.isApproximate ? "rough estimate" : "estimated"}
                      </div>
                    </td>
                    <td className="max-w-48 truncate text-ink-2">{t.note}</td>
                    <td className="num">
                      {mode === "account" ? (
                        <form action={deleteTransaction}>
                          <input type="hidden" name="id" value={t.id} />
                          <button className="text-xs text-down hover:underline" aria-label={`Delete transaction of ${fmtDate(t.date)}`}>
                            Delete
                          </button>
                        </form>
                      ) : (
                        <button type="button" className="text-xs text-down hover:underline" onClick={() => onDelete?.(t.id)}
                          aria-label={`Delete transaction of ${fmtDate(t.date)}`}>
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
