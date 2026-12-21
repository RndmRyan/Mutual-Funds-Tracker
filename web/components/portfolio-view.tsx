"use client";

import { BacktestTable, DataHealth, ForecastWarning } from "@/components/blocks";
import { PortfolioDashboard } from "@/components/portfolio-dashboard";
import { TransactionForm, type FundOption } from "@/components/transaction-form";
import { deleteTransaction } from "@/lib/actions";
import { fmtDate, fmtPkr, fmtPrice, fmtUnits } from "@/lib/format";
import type { Health } from "@/lib/queries";
import type { LocalTxn, PortfolioData } from "@/lib/portfolio-types";

export type { PortfolioData };

/** account: stored in the database. browser / memory: held client-side and priced on request. */
export type Mode = "account" | "browser" | "memory" | "sample";

export function PortfolioView({
  data, funds, today, mode, onAdd, onDelete, banner, health,
}: {
  data: PortfolioData; funds: FundOption[]; today: string; mode: Mode;
  onAdd?: (t: LocalTxn) => void; onDelete?: (id: string) => void; banner?: React.ReactNode; health?: Health | null;
}) {
  const { holdings, txns, forecasts, backtests } = data;
  const held = holdings.filter((h) => h.unitsHeld > 0);
  const value = holdings.reduce((s, h) => s + h.currentValue, 0);
  const approx = txns.some((t) => t.isApproximate);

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
    sample: "",
  }[mode];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-3 text-3xl">
            My portfolio{mode === "sample" && <span className="tag tag-in text-sm tracking-normal">Sample</span>}
          </h1>
          {txns.length > 0 && where && <p className="mt-1 text-sm text-muted-foreground">{where}</p>}
        </div>
      </div>
      {mode === "sample" && (
        <div className="sample-note" role="note">
          <p>
            <strong>This is a sample, not your money.</strong> Five made-up investments, priced with real fund
            prices, so you can see what InvestOptics does with your numbers. Add your first investment and this
            is replaced by yours. Nothing here is saved.
          </p>
          <a href="#add" className="btn shrink-0 no-underline">Add my own</a>
        </div>
      )}
      {health !== undefined && <DataHealth health={health} />}
      {banner}

      {txns.length === 0 ? (
        <div className="well p-6 text-ink-2">
          <p className="font-semibold text-ink">Nothing here yet.</p>
          <p className="mt-1">Add your first investment below: the fund, the date and the amount you put in.{mode === "account" ? "" : " No account needed."}</p>
        </div>
      ) : (
        <>
          <PortfolioDashboard data={data} />

          {approx && (
            <p className="notice">
              Some unit counts are estimates because no price was available near the date you invested. For an
              exact figure, delete that entry and add it again with the units shown on your account statement.
            </p>
          )}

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

      <section id="add" className="well scroll-mt-24 p-5">
        <h2 className="mb-4 text-lg">{mode === "sample" ? "Add your first investment" : "Add an investment or withdrawal"}</h2>
        <TransactionForm funds={funds} today={today} mode={mode === "sample" ? "memory" : mode} onAdd={onAdd} />
        <p className="mt-3 max-w-[75ch] text-xs text-ink-2">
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
                      {mode === "sample" ? null : mode === "account" ? (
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
