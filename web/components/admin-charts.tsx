"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--axis)", tick: { fill: "var(--ink-muted)", fontSize: 11 }, tickLine: false } as const;
const tooltipStyle = {
  contentStyle: {
    background: "var(--paper)", border: "1px solid var(--grid)", borderRadius: 8, fontSize: 12, color: "var(--ink)",
  },
  labelStyle: { color: "var(--ink-2)", marginBottom: 4 },
  itemStyle: { color: "var(--ink)" },
} as const;

const clock = (t: number, withDay: boolean) =>
  new Date(t).toLocaleString("en-GB", {
    ...(withDay ? { day: "numeric", month: "short" } : {}), hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });

const FORMATS = {
  count: (v: number) => new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(v),
  percent: (v: number) => `${(v * 100).toFixed(0)}%`,
  ms: (v: number) => `${Math.round(v)} ms`,
};

/** One measure over time. Times are UTC, like everything else in the pipeline. */
export function TimeSeries({
  points, name, format, series = 1, withDay = false,
}: {
  points: { t: number; value: number | null }[]; name: string; format: keyof typeof FORMATS; series?: number;
  withDay?: boolean;
}) {
  const fmt = FORMATS[format];
  if (points.filter((p) => p.value !== null).length < 2) {
    return <div className="flex h-44 items-center justify-center text-sm text-muted-foreground">Not enough data in this period yet.</div>;
  }
  return (
    <ResponsiveContainer width="100%" height={180}>
      <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]}
          tickFormatter={(t) => clock(t, withDay)} minTickGap={56} {...axis} />
        <YAxis domain={[0, "auto"]} tickFormatter={fmt} width={52} axisLine={false} {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(t) => `${clock(Number(t), true)} UTC`}
          formatter={(value) => [fmt(Number(value)), name]} />
        <Line dataKey="value" name={name} stroke={`var(--series-${series})`} strokeWidth={2} dot={false}
          isAnimationActive={false} connectNulls={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
