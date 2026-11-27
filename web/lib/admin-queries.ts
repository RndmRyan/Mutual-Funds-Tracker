import "server-only";
import { AMOUNT_BUCKETS, TXN_AGE_BUCKETS } from "@/lib/analytics";
import { query } from "@/lib/db";

/**
 * Product analytics for the admin dashboard. These read the `product` schema, which is written
 * by the StreamLens streaming pipeline (Kafka -> Spark -> Postgres), not by this app. They are
 * kept apart from lib/queries.ts on purpose: fund KPIs and usage KPIs never share a page.
 */

export const PERIODS = { "1h": { hours: 1, bucket: "1 minute" }, "24h": { hours: 24, bucket: "10 minutes" },
  "7d": { hours: 168, bucket: "1 hour" } } as const;
export type PeriodKey = keyof typeof PERIODS;
export const SOURCES = ["all", "web", "simulator"] as const;
export type SourceKey = (typeof SOURCES)[number];

export type Anomaly = {
  metric: string; label: string; unit: "count" | "rate" | "ms"; direction: "high" | "low";
  started_at: string; ended_at: string; ongoing: boolean; minutes: number; observed: number; expected: number;
};
export type Insight = {
  source: string; generatedAt: string; model: string; headline: string; narrative: string; anomalies: Anomaly[];
};
export type Share = { value: string; events: number };
export type Point = { t: number; events: number; users: number; rejectRate: number | null; loadMs: number | null };

export type Analytics = {
  insights: Insight[];
  totals: { events: number; txnAdded: number; txnRejected: number; clientErrors: number; avgLoadMs: number | null };
  sessions: {
    sessions: number; users: number; medianMinutes: number | null; medianActions: number | null;
    viewedFund: number; usedForecast: number; compared: number; addedTransaction: number; mobile: number;
  };
  series: Point[];
  topViewed: Share[]; topTransacted: Share[]; pages: Share[]; ranges: Share[];
  amounts: Share[]; txnAges: Share[]; rejections: Share[];
  pipeline: { latestWindowEnd: string | null; lastDelivery: string | null; outboxBacklog: number };
};

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? null : String(v));
const int = (v: unknown) => Number(v ?? 0);
const maybe = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function ordered(rows: Share[], order: readonly string[]): Share[] {
  return order.map((value) => rows.find((r) => r.value === value) ?? { value, events: 0 });
}

/** Returns null when the pipeline has never delivered anything (its tables do not exist yet). */
export async function getAnalytics(period: PeriodKey, source: SourceKey): Promise<Analytics | null> {
  const exists = await query<{ ok: boolean }>(`select to_regclass('product.activity_minute') is not null as ok`);
  if (!exists[0]?.ok) return null;

  const { hours, bucket } = PERIODS[period];
  const p = [hours, source];
  const scope = `window_start > now() - make_interval(hours => $1) and ($2 = 'all' or source = $2)`;
  const top = (column: string, where: string, limit = 8) =>
    query<{ value: string; events: string }>(
      `select ${column} as value, sum(events) as events from product.feature_usage
       where ${scope} and ${column} is not null and ${where}
       group by 1 order by 2 desc, 1 limit ${limit}`, p,
    ).then((rows) => rows.map((r) => ({ value: r.value, events: int(r.events) })));

  const [insights, totals, sessions, series, viewed, transacted, pages, ranges, amounts, ages, rejections, pipeline, names] =
    await Promise.all([
      query(
        `select distinct on (source) source, generated_at, model, headline, narrative, anomalies
         from product.insights where ($1 = 'all' or source = $1) order by source, generated_at desc`, [source]),
      query(
        `select sum(events) as events, sum(txn_added) as txn_added, sum(txn_rejected) as txn_rejected,
                sum(client_errors) as client_errors,
                sum(avg_load_ms * page_views) / nullif(sum(page_views) filter (where avg_load_ms is not null), 0) as avg_load_ms
         from product.activity_minute where ${scope}`, p),
      query(
        `select count(*) as sessions, count(distinct entity_id) as users,
                percentile_cont(0.5) within group (order by duration_s) / 60 as median_minutes,
                percentile_cont(0.5) within group (order by events) as median_actions,
                count(*) filter (where funds_viewed > 0) as viewed_fund,
                count(*) filter (where used_forecast) as used_forecast,
                count(*) filter (where compared) as compared,
                count(*) filter (where txn_added > 0) as added_transaction,
                count(*) filter (where device = 'mobile') as mobile
         from product.sessions
         where session_start > now() - make_interval(hours => $1) and ($2 = 'all' or source = $2)`, p),
      query(
        `select date_bin($3::interval, window_start, timestamptz '2000-01-01') as t,
                sum(events)::float / count(distinct window_start) as events,
                sum(active_users)::float / count(distinct window_start) as users,
                case when sum(txn_added + txn_rejected) >= 5
                     then sum(txn_rejected)::float / sum(txn_added + txn_rejected) end as reject_rate,
                sum(avg_load_ms * page_views) / nullif(sum(page_views) filter (where avg_load_ms is not null), 0) as load_ms
         from product.activity_minute where ${scope} group by 1 order by 1`, [...p, bucket]),
      top("fund_key", "event_type = 'page_view'"),
      top("fund_key", "event_type = 'transaction_added'"),
      top("path", "event_type = 'page_view'"),
      top("time_range", "event_type in ('range_selected', 'leaderboard_window_selected')"),
      top("amount_bucket", "event_type = 'transaction_added'"),
      top("txn_age_bucket", "event_type = 'transaction_added'"),
      top("error_code", "event_type = 'transaction_rejected'"),
      query(
        `select (select max(window_end) from product.activity_minute) as latest_window_end,
                (select max(delivered_at) from product.activity_minute) as last_delivery,
                (select count(*) from app.event_outbox) as outbox_backlog`),
      query<{ fund_key: string; fund_name: string }>(`select fund_key, fund_name from analytics.dim_fund where is_current`),
    ]);

  const fundName = new Map(names.map((n) => [n.fund_key, n.fund_name]));
  const named = (rows: Share[]) => rows.map((r) => ({ ...r, value: fundName.get(r.value) ?? r.value }));
  const t = totals[0] ?? {};
  const s = sessions[0] ?? {};
  return {
    insights: insights.map((r) => ({
      source: r.source, generatedAt: iso(r.generated_at)!, model: r.model, headline: r.headline,
      narrative: r.narrative, anomalies: r.anomalies as Anomaly[],
    })),
    totals: {
      events: int(t.events), txnAdded: int(t.txn_added), txnRejected: int(t.txn_rejected),
      clientErrors: int(t.client_errors), avgLoadMs: maybe(t.avg_load_ms),
    },
    sessions: {
      sessions: int(s.sessions), users: int(s.users), medianMinutes: maybe(s.median_minutes),
      medianActions: maybe(s.median_actions), viewedFund: int(s.viewed_fund), usedForecast: int(s.used_forecast),
      compared: int(s.compared), addedTransaction: int(s.added_transaction), mobile: int(s.mobile),
    },
    series: series.map((r) => ({
      t: (r.t as Date).getTime(), events: Number(r.events), users: Number(r.users),
      rejectRate: maybe(r.reject_rate), loadMs: maybe(r.load_ms),
    })),
    topViewed: named(viewed), topTransacted: named(transacted), pages, ranges,
    amounts: ordered(amounts, AMOUNT_BUCKETS), txnAges: ordered(ages, TXN_AGE_BUCKETS), rejections,
    pipeline: {
      latestWindowEnd: iso(pipeline[0]?.latest_window_end), lastDelivery: iso(pipeline[0]?.last_delivery),
      outboxBacklog: int(pipeline[0]?.outbox_backlog),
    },
  };
}
