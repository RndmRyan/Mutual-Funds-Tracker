import "server-only";
import { query } from "@/lib/db";

export type DelistedFund = {
  fund_key: string; fund_name: string; category: string | null;
  first_date: string; last_date: string; n_rows: number;
};
export type ActiveFund = { fund_key: string; fund_name: string; category: string | null };
export type MergedFund = {
  old_fund_key: string; old_name: string; new_fund_key: string; new_name: string | null;
  first_date: string | null; last_date: string | null; merged_at: string; merged_by: string | null;
  /** Whether the last dbt build has caught up with this merge being on (or undone). */
  applied: boolean;
  /** Undone, but the old fund only comes back at the next build. */
  undone: boolean;
};

export async function getDelistedFunds(): Promise<DelistedFund[]> {
  return query<DelistedFund>(
    `select p.fund_key, p.fund_name, p.category,
            p.first_nav_date::text as first_date, p.latest_nav_date::text as last_date,
            p.n_observations::int as n_rows
     from analytics.mart_fund_performance p
     where not p.is_active
       and not exists (select 1 from app.fund_merges m where m.old_fund_key = p.fund_key and m.undone_at is null)
     order by p.latest_nav_date desc, p.fund_name`,
  );
}

export async function getActiveFunds(): Promise<ActiveFund[]> {
  return query<ActiveFund>(
    `select fund_key, fund_name, category from analytics.mart_fund_performance
     where is_active order by category nulls last, fund_name`,
  );
}

/** Merges that are on, plus undone ones the last build has not yet reflected. */
export async function getMergedFunds(): Promise<MergedFund[]> {
  return query<MergedFund>(
    `with raw_funds as (
       select trim(both '-' from regexp_replace(lower(trim(regexp_replace(q.fund_name, '\\s+', ' ', 'g'))), '[^a-z0-9]+', '-', 'g')) as fund_key,
              max(trim(regexp_replace(q.fund_name, '\\s+', ' ', 'g'))) as fund_name,
              min(q.validity_date)::text as first_date, max(q.validity_date)::text as last_date
       from raw.nav_quotes q
       join raw.statements s using (statement_id)
       where s.parse_status = 'ok' and q.nav_rs > 0 and q.validity_date is not null
       group by 1
     )
     select m.old_fund_key, coalesce(o.fund_name, m.old_fund_key) as old_name,
            m.new_fund_key, n.fund_name as new_name, o.first_date, o.last_date,
            m.merged_at::text as merged_at, m.merged_by,
            (exists (select 1 from analytics.mart_fund_performance p where p.fund_key = m.old_fund_key)) = (m.undone_at is not null) as applied,
            m.undone_at is not null as undone
     from app.fund_merges m
     left join raw_funds o on o.fund_key = m.old_fund_key
     left join analytics.mart_fund_performance n on n.fund_key = m.new_fund_key
     where m.undone_at is null
        or exists (select 1 from analytics.mart_fund_performance p where p.fund_key = m.old_fund_key) = false
     order by m.merged_at desc`,
  );
}

export type Pipeline = {
  last_received: string | null; last_loaded: string | null;
  run: { job: string; status: string; finished_at: string | null; started_at: string } | null;
  hours: number[]; total: number; p50: string | null; p90: string | null;
};

const clockOf = (secs: number) => {
  const s = Math.round(secs) % 86400;
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
};

/** Arrival times of the daily emails in Pakistan time, over the last 90 days. */
export async function getPipeline(): Promise<Pipeline> {
  const [last] = await query<{ last_received: string | null; last_loaded: string | null }>(
    `select max(received_at)::text as last_received, max(loaded_at)::text as last_loaded
     from raw.statements where source = 'gmail_imap'`,
  );
  const [run] = await query<NonNullable<Pipeline["run"]>>(
    `select job, status, started_at::text, finished_at::text from raw.pipeline_runs order by run_id desc limit 1`,
  );
  const hourRows = await query<{ h: number; n: number }>(
    `select extract(hour from received_at at time zone 'Asia/Karachi')::int as h, count(*)::int as n
     from raw.statements
     where source = 'gmail_imap' and received_at > now() - interval '90 days'
     group by 1`,
  );
  // Arrivals straddle midnight (evening and early morning), so percentiles run on a day that starts at noon.
  const [pct] = await query<{ p50: number | null; p90: number | null }>(
    `select percentile_cont(0.5) within group (order by t) as p50, percentile_cont(0.9) within group (order by t) as p90
     from (select (extract(epoch from (received_at at time zone 'Asia/Karachi')::time) + 43200)::int % 86400 as t
           from raw.statements
           where source = 'gmail_imap' and received_at > now() - interval '90 days') x`,
  );
  const hours = Array.from({ length: 24 }, (_, h) => hourRows.find((r) => r.h === h)?.n ?? 0);
  return {
    ...last, run: run ?? null, hours, total: hours.reduce((a, b) => a + b, 0),
    p50: pct?.p50 == null ? null : clockOf(Number(pct.p50) + 43200),
    p90: pct?.p90 == null ? null : clockOf(Number(pct.p90) + 43200),
  };
}
