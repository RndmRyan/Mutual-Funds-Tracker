import "server-only";
import { query, type QueryFn } from "@/lib/db";
import type { PortfolioData } from "@/lib/portfolio-types";
import { getBacktests, getForecasts, getHoldings, getPortfolioSeries, getTransactions } from "@/lib/queries";

export type { LocalTxn, PortfolioData } from "@/lib/portfolio-types";

/** Everything the portfolio screen shows, for a stored user or a rolled-back visitor (see withRollback). */
export async function loadPortfolio(userId: string | null, run: QueryFn = query): Promise<PortfolioData> {
  if (!userId) return { holdings: [], series: [], txns: [], forecasts: [], backtests: [] };
  const [holdings, series, txns] = await Promise.all([
    getHoldings(userId, run), getPortfolioSeries(userId, run), getTransactions(userId, run),
  ]);
  const held = holdings.filter((h) => h.unitsHeld > 0).map((h) => h.fundKey);
  const [forecasts, backtests] = await Promise.all([getForecasts(held), getBacktests()]);
  return { holdings, series, txns, forecasts, backtests };
}
