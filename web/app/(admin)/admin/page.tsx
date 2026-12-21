import { TimeSeries } from "@/components/admin-charts";
import { Stat, Tabs } from "@/components/blocks";
import {
  type Anomaly, getAnalytics, type Insight, PERIODS, type PeriodKey, type Share, type SourceKey, SOURCES,
} from "@/lib/admin-queries";

export const metadata = { title: "Admin · Product analytics" };

const PERIOD_TABS = [{ key: "1h", label: "Last hour" }, { key: "24h", label: "24 hours" }, { key: "7d", label: "7 days" }];
const SOURCE_TABS = [
  { key: "all", label: "All traffic" }, { key: "web", label: "Real users" }, { key: "simulator", label: "Simulated" },
];
const SOURCE_LABEL: Record<string, string> = { web: "Real users", simulator: "Simulated traffic" };
const PAGE_LABEL: Record<string, string> = {
  "/portfolio": "My portfolio", "/funds": "Fund list", "/funds/[fundKey]": "Fund detail",
  "/leaderboard": "Leaderboard (old)", "/compare": "Compare", "/methodology": "How it works",
};
const RANGE_LABEL: Record<string, string> = {
  "1m": "1 month", "3m": "3 months", "6m": "6 months", "1y": "1 year", ytd: "This year", all: "All history",
};
const AGE_LABEL: Record<string, string> = {
  "<=7d": "Within a week", "<=30d": "Within a month", "<=1y": "Within a year", "<=5y": "1 to 5 years ago",
  ">5y": "Over 5 years ago",
};
const REASON_LABEL: Record<string, string> = {
  date_in_future: "Date in the future", date_too_old: "Date too far back", invalid_amount: "Amount not valid",
  invalid_date: "Date missing or not valid", invalid_fundKey: "No fund chosen", invalid_units: "Units not valid",
  unknown_fund: "Unknown fund",
};

const count = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(0)}%` : "–");
const clock = (iso: string) =>
  new Date(iso.replace(" ", "T")).toLocaleString("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });

function measure(a: Anomaly, v: number) {
  return a.unit === "rate" ? `${(v * 100).toFixed(0)}%` : a.unit === "ms" ? `${Math.round(v)} ms` : count.format(v);
}

/** Labelled horizontal bars. `share` adds each row's share of the total: only meaningful when the
 *  rows are the whole distribution, not a top-N cut. Plain HTML: nothing to hydrate. */
function Bars({
  rows, labels = {}, empty, share = true,
}: { rows: Share[]; labels?: Record<string, string>; empty: string; share?: boolean }) {
  const total = rows.reduce((s, r) => s + r.events, 0);
  if (total === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.events));
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.value} className="text-sm">
          <div className="flex justify-between gap-3">
            <span className="truncate">{labels[r.value] ?? r.value}</span>
            <span className="shrink-0 tabular-nums text-ink-2">
              {count.format(r.events)}{share ? ` · ${pct(r.events, total)}` : ""}
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full" style={{ background: "var(--grid)" }}>
            <div className="h-1.5 rounded-full" style={{ width: `${(r.events / max) * 100}%`, background: "var(--series-1)" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="font-medium">{title}</h2>
      {note && <p className="mb-3 mt-1 text-xs text-ink-2">{note}</p>}
      <div className={note ? "" : "mt-3"}>{children}</div>
    </section>
  );
}

function InsightBox({ insight }: { insight: Insight }) {
  const alerting = insight.anomalies.length > 0;
  return (
    <section className={alerting ? "notice" : "card"} role={alerting ? "alert" : "status"}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-medium">
          {alerting ? "Alert" : "Status"} · {SOURCE_LABEL[insight.source] ?? insight.source}: {insight.headline}
        </h2>
        <span className="text-xs text-ink-2">
          {clock(insight.generatedAt)} UTC ·{" "}
          {insight.model === "rules" ? "rule-based summary (no language model configured)" : `written by ${insight.model}`}
        </span>
      </div>
      {alerting && (
        <ul className="mt-3 space-y-1 text-sm">
          {insight.anomalies.map((a) => (
            <li key={`${a.metric}-${a.started_at}`}>
              <strong>{a.label}</strong> unusually {a.direction}: {measure(a, a.observed)} against a normal{" "}
              {measure(a, a.expected)}, for {a.minutes} min from {clock(a.started_at)} UTC
              {a.ongoing ? <strong> · ongoing</strong> : ` · ended ${clock(a.ended_at)} UTC`}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-sm">{insight.narrative}</p>
      <p className="mt-2 text-xs text-ink-2">
        Anomalies are detected by a statistical rule; the paragraph only describes them and overall usage. It
        describes how the app is used and is not a recommendation about any fund.
      </p>
    </section>
  );
}

export default async function AdminPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const period: PeriodKey = typeof sp.period === "string" && sp.period in PERIODS ? (sp.period as PeriodKey) : "24h";
  const source: SourceKey = SOURCES.includes(sp.source as SourceKey) ? (sp.source as SourceKey) : "all";
  const data = await getAnalytics(period, source);
  const href = (p: string, s: string) => `/admin?period=${p}&source=${s}`;

  if (!data) {
    return (
      <div className="card">
        <h1 className="text-xl font-semibold">Product analytics</h1>
        <p className="mt-2 text-sm text-ink-2">
          Nothing has been delivered yet. Usage events are processed by the StreamLens pipeline; once it has run
          with its Postgres sink, the numbers appear here.
        </p>
      </div>
    );
  }

  const { totals, sessions: s, pipeline } = data;
  const attempts = totals.txnAdded + totals.txnRejected;
  const funnel = [
    { label: "Sessions", n: s.sessions },
    { label: "Opened a fund", n: s.viewedFund },
    { label: "Turned on the forecast", n: s.usedForecast },
    { label: "Recorded a transaction", n: s.addedTransaction },
  ];
  const withDay = period !== "1h";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Product analytics</h1>
        <div className="flex flex-wrap gap-3">
          <Tabs items={SOURCE_TABS} current={source} hrefFor={(k) => href(period, k)} />
          <Tabs items={PERIOD_TABS} current={period} hrefFor={(k) => href(k, source)} />
          <a href="/admin/suggestions.txt" className="tab">Suggestions (.txt)</a>
        </div>
      </div>

      {data.insights.length === 0 ? (
        <section className="card text-sm text-ink-2">No insight has been generated for this traffic yet.</section>
      ) : (
        data.insights.map((i) => <InsightBox key={i.source} insight={i} />)
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" value={count.format(s.users)} sub={`${count.format(s.sessions)} sessions · ${pct(s.mobile, s.sessions)} on mobile`} />
        <Stat label="Typical session" value={s.medianMinutes === null ? "–" : `${s.medianMinutes.toFixed(1)} min`}
          sub={s.medianActions === null ? undefined : `${s.medianActions.toFixed(0)} actions (median)`} />
        <Stat label="Transactions recorded" value={count.format(totals.txnAdded)}
          sub={`${pct(totals.txnRejected, attempts)} of ${count.format(attempts)} save attempts rejected`} />
        <Stat label="Page load" value={totals.avgLoadMs === null ? "–" : `${Math.round(totals.avgLoadMs)} ms`}
          sub={`${count.format(totals.clientErrors)} browser errors in ${count.format(totals.events)} events`} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Activity" note="Events per minute.">
          <TimeSeries points={data.series.map((p) => ({ t: p.t, value: p.events }))} name="Events per minute"
            format="count" withDay={withDay} />
        </Panel>
        <Panel title="Rejected saves" note="Share of transaction save attempts the form rejected.">
          <TimeSeries points={data.series.map((p) => ({ t: p.t, value: p.rejectRate }))} name="Rejected" format="percent"
            series={2} withDay={withDay} />
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="From visit to recorded transaction" note="Share of sessions that reached each step.">
          <table className="tbl">
            <thead><tr><th>Step</th><th className="num">Sessions</th><th className="num">Of all sessions</th></tr></thead>
            <tbody>
              {funnel.map((f) => (
                <tr key={f.label}>
                  <td>{f.label}</td><td className="num">{count.format(f.n)}</td><td className="num">{pct(f.n, s.sessions)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-2">
            A session ends after 30 minutes without activity and is counted once it has ended, so the most recent
            visits are not included yet.
          </p>
        </Panel>
        <Panel title="Pages viewed">
          <Bars rows={data.pages} labels={PAGE_LABEL} empty="No page views in this period." />
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Most viewed funds" note="Fund detail pages opened, top 8.">
          <Bars rows={data.topViewed} share={false} empty="No fund pages opened in this period." />
        </Panel>
        <Panel title="Funds with the most recorded transactions" note="Top 8.">
          <Bars rows={data.topTransacted} share={false} empty="No transactions recorded in this period." />
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Time span users look at" note="Chart range and leaderboard period chosen.">
          <Bars rows={data.ranges} labels={RANGE_LABEL} empty="No range chosen in this period." />
        </Panel>
        <Panel title="Amounts entered (Rs)" note="Recorded as a range only, never the exact figure.">
          <Bars rows={data.amounts} empty="No transactions recorded in this period." />
        </Panel>
        <Panel title="How far back transactions are dated" note="Date entered, relative to the day it was recorded.">
          <Bars rows={data.txnAges} labels={AGE_LABEL} empty="No transactions recorded in this period." />
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Why saves were rejected">
          <Bars rows={data.rejections} labels={REASON_LABEL} empty="No rejected saves in this period." />
        </Panel>
        <Panel title="Pipeline" note="Kafka → Spark Structured Streaming → this database.">
          <table className="tbl">
            <tbody>
              <tr><td>Latest minute delivered</td><td className="num">{pipeline.latestWindowEnd ? `${clock(pipeline.latestWindowEnd)} UTC` : "–"}</td></tr>
              <tr><td>Last delivery</td><td className="num">{pipeline.lastDelivery ? `${clock(pipeline.lastDelivery)} UTC` : "–"}</td></tr>
              <tr><td>Events waiting to be picked up</td><td className="num">{count.format(pipeline.outboxBacklog)}</td></tr>
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-2">
            A minute is delivered about 6 minutes after it ends, so late events can still be counted. If events
            keep waiting here, the pipeline is not running.
          </p>
        </Panel>
      </div>
    </div>
  );
}
