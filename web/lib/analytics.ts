/**
 * Product analytics: the vocabulary shared by the browser tracker, the server and the
 * StreamLens data contract (streamlens/contracts/registry.py, contract "clickstream").
 * Changing a name or bucket here is a contract change: update both sides together.
 *
 * What is recorded: which page or control was used, the fund it concerned, the chart range
 * chosen, and for transactions the amount as a RANGE and how far back the date was.
 * What is never recorded: exact amounts, units, notes, names, emails or the real user id.
 */

/** Events the browser may report. */
export const CLIENT_EVENT_TYPES = [
  "page_view", "range_selected", "forecast_toggled", "compare_run", "category_filtered",
  "leaderboard_window_selected", "client_error",
] as const;

/** Events only the server can state as fact. */
export const SERVER_EVENT_TYPES = [
  "signed_in", "transaction_added", "transaction_rejected", "transaction_deleted",
] as const;

export type ClientEventType = (typeof CLIENT_EVENT_TYPES)[number];
export type EventType = ClientEventType | (typeof SERVER_EVENT_TYPES)[number];

export type EventProps = {
  path?: string; // route template, e.g. /funds/[fundKey], never a raw URL
  fund_key?: string;
  category?: string;
  range?: string; // chart range or leaderboard window: 1m | 3m | 6m | 1y | ytd | all
  forecast_on?: boolean;
  fund_count?: number;
  txn_type?: "buy" | "sell";
  amount_bucket?: string;
  txn_age_bucket?: string;
  units_given?: boolean;
  error_code?: string;
  load_ms?: number;
  device?: "mobile" | "desktop";
};

export const AMOUNT_BUCKETS = ["<10k", "10k-50k", "50k-100k", "100k-500k", "500k-1m", "1m+"] as const;

export function amountBucket(amountPkr: number): (typeof AMOUNT_BUCKETS)[number] {
  if (amountPkr < 10_000) return "<10k";
  if (amountPkr < 50_000) return "10k-50k";
  if (amountPkr < 100_000) return "50k-100k";
  if (amountPkr < 500_000) return "100k-500k";
  if (amountPkr < 1_000_000) return "500k-1m";
  return "1m+";
}

export const TXN_AGE_BUCKETS = ["<=7d", "<=30d", "<=1y", "<=5y", ">5y"] as const;

/** How far back the entered transaction date is, relative to today (both YYYY-MM-DD). */
export function txnAgeBucket(txnDate: string, today: string): (typeof TXN_AGE_BUCKETS)[number] {
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${txnDate}T00:00:00Z`)) / 86_400_000;
  if (days <= 7) return "<=7d";
  if (days <= 30) return "<=30d";
  if (days <= 365) return "<=1y";
  if (days <= 1826) return "<=5y";
  return ">5y";
}
