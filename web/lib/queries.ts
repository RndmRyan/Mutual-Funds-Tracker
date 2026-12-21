import "server-only";
import { query, type QueryFn } from "@/lib/db";
import { num } from "@/lib/format";

const n = (v: unknown) => num(v);

/* ----------------------------- market data ----------------------------- */

export type Health = {
  latestStatementDate: string; latestNavDate: string; fundsTracked: number;
  priceDatesTracked: number; businessDaysStale: number; isFresh: boolean;
};

export async function getHealth(): Promise<Health | null> {
  const rows = await query(`select * from analytics.mart_data_health`);
  const r = rows[0];
  if (!r) return null;
  return {
    latestStatementDate: r.latest_statement_date, latestNavDate: r.latest_nav_date,
    fundsTracked: Number(r.funds_tracked), priceDatesTracked: Number(r.price_dates_tracked),
    businessDaysStale: Number(r.business_days_stale), isFresh: r.is_fresh,
  };
}

export type FundPerf = {
  fundKey: string; fundName: string; category: string; fundGroup: string | null;
  launchDate: string | null; latestNavDate: string; latestNav: number; firstNavDate: string;
  nObservations: number; isActive: boolean;
  ret1m: number | null; ret3m: number | null; ret6m: number | null; ret1y: number | null;
  retYtd: number | null; retSinceTracked: number | null;
  volatility: number | null; maxDrawdown: number | null; sharpe: number | null; riskFreeRate: number | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toPerf = (r: any): FundPerf => ({
  fundKey: r.fund_key, fundName: r.fund_name, category: r.category, fundGroup: r.fund_group,
  launchDate: r.launch_date, latestNavDate: r.latest_nav_date, latestNav: Number(r.latest_nav_rs),
  firstNavDate: r.first_nav_date, nObservations: Number(r.n_observations), isActive: r.is_active,
  ret1m: n(r.ret_1m), ret3m: n(r.ret_3m), ret6m: n(r.ret_6m), ret1y: n(r.ret_1y), retYtd: n(r.ret_ytd),
  retSinceTracked: n(r.ret_since_tracked), volatility: n(r.annual_volatility),
  maxDrawdown: n(r.max_drawdown), sharpe: n(r.sharpe_1y), riskFreeRate: n(r.risk_free_rate),
});

export async function getFunds(): Promise<FundPerf[]> {
  const rows = await query(`select * from analytics.mart_fund_performance order by category, fund_name`);
  return rows.map(toPerf);
}

export async function getFund(fundKey: string): Promise<FundPerf | null> {
  const rows = await query(`select * from analytics.mart_fund_performance where fund_key = $1`, [fundKey]);
  return rows[0] ? toPerf(rows[0]) : null;
}

export type NavPoint = { date: string; nav: number };

export async function getNavSeries(fundKey: string, from: string): Promise<NavPoint[]> {
  const rows = await query(
    `select nav_date, nav_rs from analytics.fct_nav where fund_key = $1 and nav_date >= $2 order by nav_date`,
    [fundKey, from],
  );
  return rows.map((r) => ({ date: r.nav_date, nav: Number(r.nav_rs) }));
}

/** Daily (forward-filled) prices for several funds, for the rebased comparison. */
export async function getDailySeries(fundKeys: string[], from: string) {
  const rows = await query(
    `select fund_key, nav_date, nav_rs from analytics.fct_nav_daily
      where fund_key = any($1::text[]) and nav_date >= $2 order by nav_date`,
    [fundKeys, from],
  );
  return rows.map((r) => ({ fundKey: r.fund_key as string, date: r.nav_date as string, nav: Number(r.nav_rs) }));
}

export type LeaderRow = {
  fundKey: string; fundName: string; category: string; returnValue: number;
  volatility: number | null; sharpe: number | null; rankOverall: number; rankInCategory: number;
};

export async function getLeaderboard(window: string, category: string | null): Promise<LeaderRow[]> {
  const rows = await query(
    `select * from analytics.mart_leaderboard
      where return_window = $1 and ($2::text is null or category = $2)
      order by return_value desc`,
    [window, category],
  );
  return rows.map((r) => ({
    fundKey: r.fund_key, fundName: r.fund_name, category: r.category, returnValue: Number(r.return_value),
    volatility: n(r.annual_volatility), sharpe: n(r.sharpe_1y),
    rankOverall: Number(r.rank_overall), rankInCategory: Number(r.rank_in_category),
  }));
}

/* ------------------------------ forecasts ------------------------------ */

export type Forecast = {
  fundKey: string; asOfDate: string; horizonDays: number; targetDate: string;
  navAsOf: number; p10: number; p50: number; p90: number;
};

export async function getForecasts(fundKeys: string[]): Promise<Forecast[]> {
  if (fundKeys.length === 0) return [];
  const rows = await query(
    `select distinct on (fund_key, horizon_days) *
       from ml.nav_forecasts
      where fund_key = any($1::text[])
      order by fund_key, horizon_days, as_of_date desc`,
    [fundKeys],
  );
  return rows.map((r) => ({
    fundKey: r.fund_key, asOfDate: r.as_of_date, horizonDays: Number(r.horizon_days), targetDate: r.target_date,
    navAsOf: Number(r.nav_as_of), p10: Number(r.nav_p10), p50: Number(r.nav_p50), p90: Number(r.nav_p90),
  }));
}

export type Backtest = {
  horizonDays: number; status: string; reason: string | null; nTest: number | null;
  maeModel: number | null; maeNaive: number | null; coverage80: number | null; trainedAt: string;
};

export async function getBacktests(): Promise<Backtest[]> {
  const rows = await query(
    `select distinct on (horizon_days) * from ml.forecast_backtests order by horizon_days, trained_at desc`,
  );
  return rows.map((r) => ({
    horizonDays: Number(r.horizon_days), status: r.status, reason: r.reason, nTest: n(r.n_test),
    maeModel: n(r.mae_model), maeNaive: n(r.mae_naive), coverage80: n(r.coverage_80),
    trainedAt: new Date(r.trained_at).toISOString(),
  }));
}

/* ------------------------------ portfolio ------------------------------ */
/* Every function below takes the signed-in user's id and filters by it.   */

export type Holding = {
  fundKey: string; fundName: string; category: string; unitsHeld: number; invested: number;
  withdrawn: number; latestPrice: number; latestNavDate: string; currentValue: number; gain: number;
  hasApproximateUnits: boolean;
};

export async function getHoldings(userId: string, run: QueryFn = query): Promise<Holding[]> {
  const rows = await run(
    `select * from analytics.vw_portfolio_holdings where user_id = $1 order by current_value_pkr desc`,
    [userId],
  );
  return rows.map((r) => ({
    fundKey: r.fund_key, fundName: r.fund_name, category: r.category, unitsHeld: Number(r.units_held),
    invested: Number(r.invested_pkr), withdrawn: Number(r.withdrawn_pkr), latestPrice: Number(r.latest_price_rs),
    latestNavDate: r.latest_nav_date, currentValue: Number(r.current_value_pkr), gain: Number(r.gain_pkr),
    hasApproximateUnits: r.has_approximate_units,
  }));
}

export type PortfolioPoint = { date: string; value: number; invested: number };

export async function getPortfolioSeries(userId: string, run: QueryFn = query): Promise<PortfolioPoint[]> {
  const rows = await run(
    `select nav_date, sum(value_pkr) as value_pkr, sum(net_invested_pkr) as net_invested_pkr
       from analytics.vw_portfolio_daily where user_id = $1
      group by nav_date order by nav_date`,
    [userId],
  );
  return rows.map((r) => ({ date: r.nav_date, value: Number(r.value_pkr), invested: Number(r.net_invested_pkr) }));
}

export type HoldingPoint = { fundKey: string; date: string; value: number; invested: number };

/** The same, one line per fund: what each holding was worth each day next to what went into it. */
export async function getHoldingSeries(userId: string, run: QueryFn = query): Promise<HoldingPoint[]> {
  const rows = await run(
    `select fund_key, nav_date, value_pkr, net_invested_pkr
       from analytics.vw_portfolio_daily where user_id = $1 order by nav_date, fund_key`,
    [userId],
  );
  return rows.map((r) => ({
    fundKey: r.fund_key, date: r.nav_date, value: Number(r.value_pkr), invested: Number(r.net_invested_pkr),
  }));
}

export type Txn = {
  id: string; fundKey: string; fundName: string; type: "buy" | "sell"; date: string; amount: number;
  units: number | null; price: number | null; priceDate: string | null; unitsAreExact: boolean;
  isApproximate: boolean; note: string | null;
};

export async function getTransactions(userId: string, run: QueryFn = query): Promise<Txn[]> {
  const rows = await run(
    `select t.*, coalesce(f.fund_name, t.fund_key) as fund_name
       from analytics.vw_portfolio_transactions t
       left join analytics.dim_fund f on f.fund_key = t.fund_key and f.is_current
      where t.user_id = $1
      order by t.txn_date desc, t.created_at desc`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.transaction_id, fundKey: r.fund_key, fundName: r.fund_name, type: r.txn_type, date: r.txn_date,
    amount: Number(r.amount_pkr), units: n(r.units), price: n(r.price_rs), priceDate: r.price_date,
    unitsAreExact: r.units_are_exact, isApproximate: Boolean(r.is_approximate), note: r.note,
  }));
}

/* ------------------------------- pipeline ------------------------------ */

export type PipelineStats = {
  emailsLoaded: number; emailsRejected: number; pdfsLoaded: number; priceRows: number;
  firstStatement: string | null; lastStatement: string | null; lastRunAt: string | null;
};

/** Live counts for the project page, straight from the raw layer. */
export async function getPipelineStats(): Promise<PipelineStats> {
  const [r] = await query(`
    select
      count(*) filter (where source = 'gmail_imap' and parse_status = 'ok')     as emails_loaded,
      count(*) filter (where source = 'gmail_imap' and parse_status = 'failed') as emails_rejected,
      count(*) filter (where source = 'gmail_pdf' and parse_status = 'ok')      as pdfs_loaded,
      min(statement_date) filter (where parse_status = 'ok')                    as first_statement,
      max(statement_date) filter (where parse_status = 'ok')                    as last_statement,
      (select count(*) from raw.nav_quotes)                                      as price_rows,
      (select max(finished_at) from raw.pipeline_runs where status = 'ok')       as last_run_at
    from raw.statements`);
  return {
    emailsLoaded: Number(r.emails_loaded), emailsRejected: Number(r.emails_rejected),
    pdfsLoaded: Number(r.pdfs_loaded), priceRows: Number(r.price_rows),
    firstStatement: r.first_statement, lastStatement: r.last_statement,
    lastRunAt: r.last_run_at ? new Date(r.last_run_at).toISOString() : null,
  };
}
