import Link from "next/link";
import { notFound } from "next/navigation";
import { NavChart } from "@/components/charts";
import { BacktestTable, ForecastWarning, RANGE_TABS, Stat, Tabs } from "@/components/ui";
import { fmtDate, fmtPct, fmtPrice, fmtRatio, parseRange, rangeStart, toneClass } from "@/lib/format";
import { getBacktests, getForecasts, getFund, getNavSeries } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export async function generateMetadata({ params }: { params: Promise<{ fundKey: string }> }) {
  await requireUser();
  const fund = await getFund((await params).fundKey);
  return { title: fund?.fundName ?? "Fund" };
}

export default async function FundPage({
  params, searchParams,
}: {
  params: Promise<{ fundKey: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const { fundKey } = await params;
  const sp = await searchParams;
  const fund = await getFund(fundKey);
  if (!fund) notFound();

  const range = parseRange(sp.range);
  const showForecast = sp.forecast === "1";
  const [points, forecasts, backtests] = await Promise.all([
    getNavSeries(fundKey, rangeStart(range, fund.latestNavDate)),
    getForecasts([fundKey]),
    getBacktests(),
  ]);
  const href = (r: string, f: boolean) => `/funds/${fundKey}?range=${r}${f ? "&forecast=1" : ""}`;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/funds" className="text-sm text-ink-2 hover:underline">← All funds</Link>
        <h1 className="mt-1 text-2xl font-semibold">{fund.fundName}</h1>
        <p className="text-sm text-ink-2">
          {fund.category}{fund.fundGroup ? ` · ${fund.fundGroup}` : ""}
          {fund.launchDate ? ` · launched ${fmtDate(fund.launchDate)}` : ""}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Latest price (NAV)" value={`Rs ${fmtPrice(fund.latestNav)}`} sub={`as of ${fmtDate(fund.latestNavDate)}`} />
        <Stat label="1-year return" value={fmtPct(fund.ret1y)} tone={toneClass(fund.ret1y)}
          sub={`1M ${fmtPct(fund.ret1m)} · 3M ${fmtPct(fund.ret3m)} · YTD ${fmtPct(fund.retYtd)}`} />
        <Stat label="Volatility (yearly)" value={fund.volatility === null ? "–" : `${(fund.volatility * 100).toFixed(1)}%`}
          sub={`Worst fall from a peak: ${fund.maxDrawdown === null ? "–" : `${(fund.maxDrawdown * 100).toFixed(1)}%`}`} />
        <Stat label="Risk-adjusted score" value={fmtRatio(fund.sharpe)}
          sub={fund.riskFreeRate === null ? undefined : `Sharpe-style, vs ${(fund.riskFreeRate * 100).toFixed(1)}% risk-free rate`} />
      </div>

      <section className="card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Price over time</h2>
          <Tabs items={RANGE_TABS} current={range} hrefFor={(k) => href(k, showForecast)} />
        </div>
        <NavChart
          points={points}
          forecast={showForecast ? forecasts.map((f) => ({ date: f.targetDate, p10: f.p10, p50: f.p50, p90: f.p90 })) : []}
        />
        <p className="mt-2 text-xs text-ink-2">
          Tracked since {fmtDate(fund.firstNavDate)} · {fund.nObservations} price dates. Price return only:
          dividends paid out by the fund are not added back.
        </p>
      </section>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Experimental forecast</h2>
          {forecasts.length > 0 && (
            <Link href={href(range, !showForecast)} className="btn btn-quiet" scroll={false}>
              {showForecast ? "Hide on chart" : "Show on chart"}
            </Link>
          )}
        </div>
        <ForecastWarning />
        {forecasts.length === 0 ? (
          <p className="text-sm text-ink-2">
            No forecast for this fund yet. The model needs several months of real daily prices before it will
            produce anything.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>By</th><th className="num">Lower end (Rs)</th><th className="num">Middle (Rs)</th>
                    <th className="num">Upper end (Rs)</th><th className="num">Middle vs today</th>
                  </tr>
                </thead>
                <tbody>
                  {forecasts.map((f) => (
                    <tr key={f.horizonDays}>
                      <td>{fmtDate(f.targetDate)} <span className="text-muted">({f.horizonDays} days)</span></td>
                      <td className="num">{fmtPrice(f.p10)}</td>
                      <td className="num">{fmtPrice(f.p50)}</td>
                      <td className="num">{fmtPrice(f.p90)}</td>
                      <td className={`num ${toneClass(f.p50 / f.navAsOf - 1)}`}>{fmtPct(f.p50 / f.navAsOf - 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-ink-2">
              The model expects the price to land between the lower and upper end about 8 times in 10. Based
              on prices up to {fmtDate(forecasts[0].asOfDate)}.
            </p>
            <h3 className="text-sm font-medium">How the model did on data it had not seen (all funds)</h3>
            <BacktestTable backtests={backtests} />
          </>
        )}
      </section>
    </div>
  );
}
