import "server-only";
import { query, type QueryFn } from "@/lib/db";
import { EMPTY_PORTFOLIO, type PortfolioData } from "@/lib/portfolio-types";
import { getBacktests, getForecasts, getHoldingSeries, getHoldings, getPortfolioSeries, getTransactions } from "@/lib/queries";

export type { LocalTxn, PortfolioData } from "@/lib/portfolio-types";

/** Everything the portfolio screen shows, for a stored user or a rolled-back visitor (see withRollback). */
export async function loadPortfolio(userId: string | null, run: QueryFn = query): Promise<PortfolioData> {
  if (!userId) return EMPTY_PORTFOLIO;
  // One after another: a visitor's preview runs on a single transaction client, which takes one query at a time.
  const holdings = await getHoldings(userId, run);
  const series = await getPortfolioSeries(userId, run);
  const byFund = await getHoldingSeries(userId, run);
  const txns = await getTransactions(userId, run);
  const held = holdings.filter((h) => h.unitsHeld > 0).map((h) => h.fundKey);
  const [forecasts, backtests] = await Promise.all([getForecasts(held), getBacktests()]);
  return { holdings, series, byFund, txns, forecasts, backtests };
}
