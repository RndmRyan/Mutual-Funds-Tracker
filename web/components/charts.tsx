"use client";

import {
  Area, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const SERIES = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `var(--series-${i})`);
const DAY = 86_400_000;
const ts = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

const dateTick = (t: number) =>
  new Date(t).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const dateLabel = (t: number) =>
  new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const precise = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });

const axis = { stroke: "var(--axis)", tick: { fill: "var(--ink-muted)", fontSize: 11 }, tickLine: false } as const;
const tooltipStyle = {
  contentStyle: {
    background: "var(--paper)", border: "1px solid var(--grid)", borderRadius: 8, fontSize: 12, color: "var(--ink)",
  },
  labelStyle: { color: "var(--ink-2)", marginBottom: 4 },
  itemStyle: { color: "var(--ink)" },
} as const;

const legendText = (value: string) => <span style={{ color: "var(--ink-2)" }}>{value}</span>;

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">{children}</div>;
}

/** Single fund price line, optionally followed by a forecast range. */
export function NavChart({
  points, forecast = [],
}: {
  points: { date: string; nav: number }[];
  forecast?: { date: string; p10: number; p50: number; p90: number }[];
}) {
  if (points.length < 2) return <Empty>Not enough price history in this range to draw a line yet.</Empty>;
  const last = points[points.length - 1];
  const data: Record<string, unknown>[] = points.map((p) => ({ t: ts(p.date), nav: p.nav }));
  if (forecast.length) {
    data[data.length - 1] = { t: ts(last.date), nav: last.nav, mid: last.nav, range: [last.nav, last.nav] };
    for (const f of forecast) data.push({ t: ts(f.date), mid: f.p50, range: [f.p10, f.p90] });
  }
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={dateTick}
          minTickGap={48} {...axis} />
        <YAxis domain={["auto", "auto"]} tickFormatter={(v) => precise.format(v)} width={56} axisLine={false} {...axis} />
        <Tooltip
          {...tooltipStyle}
          labelFormatter={(t) => dateLabel(Number(t))}
          formatter={(value, name) => {
            if (Array.isArray(value)) return [`${precise.format(value[0])} – ${precise.format(value[1])}`, name];
            return [precise.format(Number(value)), name];
          }}
        />
        {forecast.length > 0 && <Legend verticalAlign="top" align="right" height={28} iconType="plainline" formatter={legendText}
          wrapperStyle={{ fontSize: 12, color: "var(--ink-2)" }} />}
        {forecast.length > 0 && (
          <Area dataKey="range" name="Model range (10th–90th pct)" stroke="none" fill="var(--band)" fillOpacity={0.3}
            isAnimationActive={false} connectNulls />
        )}
        <Line dataKey="nav" name="NAV (Rs)" stroke="var(--series-1)" strokeWidth={2} dot={false}
          isAnimationActive={false} />
        {forecast.length > 0 && (
          <Line dataKey="mid" name="Model midpoint" stroke="var(--series-1)" strokeWidth={2} strokeDasharray="5 4"
            dot={{ r: 3 }} isAnimationActive={false} connectNulls />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Several funds rebased to 100 at the start of the range. */
export function CompareChart({
  series,
}: {
  series: { key: string; name: string; slot: number; points: { date: string; value: number }[] }[];
}) {
  const byDate = new Map<number, Record<string, number>>();
  for (const s of series) {
    for (const p of s.points) {
      const t = ts(p.date);
      byDate.set(t, { ...(byDate.get(t) ?? { t }), [s.key]: p.value });
    }
  }
  const data = [...byDate.values()].sort((a, b) => a.t - b.t);
  if (data.length < 2) return <Empty>Not enough overlapping history to compare these funds yet.</Empty>;
  return (
    <ResponsiveContainer width="100%" height={340}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={dateTick}
          minTickGap={48} {...axis} />
        <YAxis domain={["auto", "auto"]} width={44} axisLine={false} {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(t) => dateLabel(Number(t))}
          formatter={(value, name) => [Number(value).toFixed(1), name]} />
        <Legend verticalAlign="top" align="left" height={36} iconType="plainline" formatter={legendText}
          wrapperStyle={{ fontSize: 12, color: "var(--ink-2)" }} />
        {series.map((s) => (
          <Line key={s.key} dataKey={s.key} name={s.name} stroke={SERIES[s.slot % SERIES.length]} strokeWidth={2}
            dot={false} isAnimationActive={false} connectNulls />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Portfolio value against the net money put in. */
export function PortfolioChart({ points }: { points: { date: string; value: number; invested: number }[] }) {
  if (points.length < 2) return <Empty>Your value-over-time line appears once there are two days of prices.</Empty>;
  const data = points.map((p) => ({ t: ts(p.date), value: p.value, invested: p.invested }));
  const span = (data[data.length - 1].t - data[0].t) / DAY;
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} minTickGap={48}
          tickFormatter={span < 120 ? (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : dateTick}
          {...axis} />
        <YAxis domain={["auto", "auto"]} tickFormatter={(v) => compact.format(v)} width={48} axisLine={false} {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(t) => dateLabel(Number(t))}
          formatter={(value, name) => [`Rs ${precise.format(Number(value))}`, name]} />
        <Legend verticalAlign="top" align="left" height={32} iconType="plainline" formatter={legendText}
          wrapperStyle={{ fontSize: 12, color: "var(--ink-2)" }} />
        <Line dataKey="value" name="Portfolio value" stroke="var(--series-1)" strokeWidth={2} dot={false}
          isAnimationActive={false} />
        <Line dataKey="invested" name="Net amount invested" stroke="var(--ink-muted)" strokeWidth={2} strokeDasharray="5 4"
          dot={false} isAnimationActive={false} type="stepAfter" />
      </LineChart>
    </ResponsiveContainer>
  );
}
