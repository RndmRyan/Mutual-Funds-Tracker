"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Area, CartesianGrid, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { RANGE_TABS } from "@/components/blocks";
import { fmtDate, fmtPct, fmtPkr, fmtPrice, fmtSignedPkr, fmtUnits, rangeStart, toneClass, type RangeKey } from "@/lib/format";
import type { PortfolioData } from "@/lib/portfolio-types";
import { xirr } from "@/lib/xirr";

/* The investor's own numbers, shaped: every figure here comes from what they put in, never from a
 * fund's headline return. It states what happened and leaves the conclusions to them. */

const SLOTS = [1, 2, 3, 4, 5, 6, 7].map((i) => `var(--series-${i})`);
const OTHER = "var(--series-8)"; // an eighth holding onwards shares one grey rather than cycling hues
const ts = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const DAY = 86_400_000;
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const shortDate = (t: number) => new Date(t).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const longDate = (t: number) =>
  new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const axis = { stroke: "var(--axis)", tick: { fill: "var(--ink-muted)", fontSize: 12 }, tickLine: false } as const;
const tip = {
  contentStyle: { background: "var(--paper)", border: "1px solid var(--rule)", borderRadius: 10, fontSize: 12, color: "var(--ink)" },
  labelStyle: { color: "var(--ink-2)", marginBottom: 4 },
  itemStyle: { color: "var(--ink)", padding: 0 },
} as const;

type Row = {
  fundKey: string; fundName: string; category: string; color: string; firstDate: string;
  invested: number; withdrawn: number; value: number; gain: number; pct: number | null; perYear: number | null;
  units: number; price: number;
};

function months(fromIso: string, toIso: string) {
  const m = Math.round((ts(toIso) - ts(fromIso)) / DAY / 30.44);
  return m < 1 ? "under a month" : m === 1 ? "1 month" : m < 24 ? `${m} months` : `${(m / 12).toFixed(1)} years`;
}

export function PortfolioDashboard({ data, preview = false }: { data: PortfolioData; preview?: boolean }) {
  const [range, setRange] = useState<RangeKey>("all");
  const { holdings, series, byFund, txns } = data;
  const latest = series.at(-1)?.date ?? null;

  const rows: Row[] = useMemo(() => {
    const first = new Map<string, string>();
    for (const t of txns) if (!first.has(t.fundKey) || t.date < first.get(t.fundKey)!) first.set(t.fundKey, t.date);
    return holdings
      .map((h) => ({ h, firstDate: first.get(h.fundKey) ?? h.latestNavDate }))
      .sort((a, b) => a.firstDate.localeCompare(b.firstDate) || a.h.fundName.localeCompare(b.h.fundName))
      .map(({ h, firstDate }, i) => {
        const flows = txns.filter((t) => t.fundKey === h.fundKey && t.units !== null)
          .map((t) => ({ date: t.date, amount: t.type === "buy" ? -t.amount : t.amount }));
        return {
          fundKey: h.fundKey, fundName: h.fundName, category: h.category, color: i < SLOTS.length ? SLOTS[i] : OTHER,
          firstDate, invested: h.invested, withdrawn: h.withdrawn, value: h.currentValue, gain: h.gain,
          pct: h.invested > 0 ? h.gain / h.invested : null,
          perYear: latest ? xirr([...flows, { date: latest, amount: h.currentValue }]) : null,
          units: h.unitsHeld, price: h.latestPrice,
        };
      });
  }, [holdings, txns, latest]);

  const invested = rows.reduce((s, r) => s + r.invested, 0);
  const withdrawn = rows.reduce((s, r) => s + r.withdrawn, 0);
  const value = rows.reduce((s, r) => s + r.value, 0);
  const gain = value + withdrawn - invested;
  const annual = latest
    ? xirr([
        ...txns.filter((t) => t.units !== null).map((t) => ({ date: t.date, amount: t.type === "buy" ? -t.amount : t.amount })),
        { date: latest, amount: value },
      ])
    : null;

  const from = latest ? rangeStart(range, latest) : "";
  const stacked = useMemo(() => {
    const m = new Map<number, Record<string, number>>();
    for (const p of byFund) {
      if (p.date < from) continue;
      const t = ts(p.date);
      m.set(t, { ...(m.get(t) ?? { t }), [p.fundKey]: p.value });
    }
    for (const p of series) {
      const row = m.get(ts(p.date));
      if (row) row.invested = p.invested;
    }
    return [...m.values()].sort((a, b) => a.t - b.t);
  }, [byFund, series, from]);

  const growth = useMemo(() => {
    const m = new Map<number, Record<string, number>>();
    for (const p of byFund) {
      if (p.date < from || p.invested <= 0) continue;
      const t = ts(p.date);
      m.set(t, { ...(m.get(t) ?? { t }), [p.fundKey]: (p.value / p.invested - 1) * 100 });
    }
    return [...m.values()].sort((a, b) => a.t - b.t);
  }, [byFund, from]);

  const ranked = [...rows].filter((r) => r.pct !== null).sort((a, b) => b.pct! - a.pct!);
  const maxGain = Math.max(1, ...rows.map((r) => Math.abs(r.gain)));
  const anyLoss = rows.some((r) => r.gain < 0);
  const nameOf = (key: string) => rows.find((r) => r.fundKey === key)?.fundName ?? key;
  const tick = stacked.length > 1 && (stacked.at(-1)!.t - stacked[0].t) / DAY < 120
    ? (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
    : shortDate;
  const chartH = preview ? 220 : 280;

  return (
    <div className="dash">
      <dl className="dash-kpis">
        <Kpi label="Total invested" value={fmtPkr(invested)}
          sub={withdrawn > 0 ? `${fmtPkr(withdrawn)} taken out` : `${rows.length} ${rows.length === 1 ? "fund" : "funds"}`} />
        <Kpi label="Worth today" value={fmtPkr(value)} sub={latest ? `at prices of ${fmtDate(latest)}` : undefined} />
        <Kpi label="Total profit" value={fmtSignedPkr(gain)} tone={toneClass(gain)}
          sub={invested > 0 ? `${fmtPct(gain / invested)} on what you put in` : undefined} />
        <Kpi label="Return per year" value={fmtPct(annual)} tone={toneClass(annual)}
          sub={annual === null ? "Needs 30 days of history" : "Money-weighted (XIRR)"} />
      </dl>

      {!preview && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg">How it grew</h2>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Chart range">
            {RANGE_TABS.map((t) => (
              <button key={t.key} type="button" className="tab" aria-current={t.key === range}
                onClick={() => setRange(t.key as RangeKey)}>{t.label}</button>
            ))}
          </div>
        </div>
      )}

      <div className="dash-grid">
        <section className="dash-panel @4xl:col-span-7" aria-labelledby="d-value">
          <h3 id="d-value" className="dash-title">Value over time, by holding</h3>
          <p className="dash-note">Each band is one fund; the dashed line is the money you had put in.</p>
          {stacked.length < 2 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={chartH}>
              <ComposedChart data={stacked} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={tick} minTickGap={44} {...axis} />
                <YAxis tickFormatter={(v) => compact.format(v)} width={44} axisLine={false} {...axis} />
                {!preview && (
                  <Tooltip {...tip} labelFormatter={(t) => longDate(Number(t))}
                    formatter={(v, k) => [fmtPkr(Number(v)), k === "invested" ? "Put in so far" : nameOf(String(k))]} />
                )}
                {rows.map((r) => (
                  <Area key={r.fundKey} dataKey={r.fundKey} stackId="v" type="monotone" stroke="var(--paper)" strokeWidth={1}
                    fill={r.color} fillOpacity={0.88} isAnimationActive={false} connectNulls />
                ))}
                <Line dataKey="invested" stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="5 4" dot={false}
                  type="stepAfter" isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
          <Swatches rows={rows} extra="Put in so far" />
        </section>

        <section className="dash-panel @4xl:col-span-5" aria-labelledby="d-profit">
          <h3 id="d-profit" className="dash-title">Profit by fund</h3>
          <p className="dash-note">Rupees gained or lost in each holding, largest first.</p>
          <ol className="mt-4 space-y-3">
            {[...rows].sort((a, b) => b.gain - a.gain).map((r) => (
              <li key={r.fundKey} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1"
                title={`${r.fundName}: ${fmtSignedPkr(r.gain)} (${fmtPct(r.pct, 1)})`}>
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: r.color }} />
                  <span className="truncate">{r.fundName}</span>
                </span>
                <span className={`text-sm font-semibold tabular-nums ${toneClass(r.gain)}`}>
                  {fmtSignedPkr(r.gain)}
                </span>
                <span className="col-span-2 flex h-2.5" aria-hidden>
                  {anyLoss && (
                    <span className="flex flex-1 justify-end">
                      {r.gain < 0 && <span className="dash-bar bg-down" style={{ width: `${(-r.gain / maxGain) * 100}%` }} />}
                    </span>
                  )}
                  <span className={`flex flex-1 ${anyLoss ? "border-l border-ink-muted/40" : ""}`}>
                    {r.gain > 0 && <span className="dash-bar bg-up" style={{ width: `${(r.gain / maxGain) * 100}%` }} />}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          {!preview && (
            <p className="mt-4 text-xs text-ink-muted">
              Price changes only. Funds that pay income out as new units, such as daily-income funds, can show
              little price growth here.
            </p>
          )}
        </section>

        <section className="dash-panel @4xl:col-span-7" aria-labelledby="d-growth">
          <h3 id="d-growth" className="dash-title">Return on each holding since you bought it</h3>
          <p className="dash-note">Value against the money in that fund, so every line starts at 0% on its first day.</p>
          {growth.length < 2 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={chartH}>
              <LineChart data={growth} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={tick} minTickGap={44} {...axis} />
                <YAxis tickFormatter={(v) => `${Number(v).toFixed(0)}%`} width={40} axisLine={false} {...axis} />
                {!preview && (
                  <Tooltip {...tip} labelFormatter={(t) => longDate(Number(t))}
                    formatter={(v, k) => [`${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(1)}%`, nameOf(String(k))]} />
                )}
                {rows.map((r) => (
                  <Line key={r.fundKey} dataKey={r.fundKey} stroke={r.color} strokeWidth={2} dot={false}
                    isAnimationActive={false} connectNulls />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
          <Swatches rows={rows} />
        </section>

        <section className="dash-panel @4xl:col-span-5" aria-labelledby="d-mix">
          <h3 id="d-mix" className="dash-title">Where your money is today</h3>
          <p className="dash-note">Share of today&apos;s value, next to the share you put in.</p>
          <div className="mt-4 flex h-4 gap-[2px] overflow-hidden rounded-[4px]" aria-hidden>
            {rows.filter((r) => r.value > 0).map((r) => (
              <span key={r.fundKey} style={{ width: `${(r.value / value) * 100}%`, background: r.color }} />
            ))}
          </div>
          <table className="mt-4 w-full text-sm">
            <thead className="sr-only"><tr><th>Fund</th><th>Share of value</th><th>Share put in</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.fundKey} className="border-b border-rule last:border-0">
                  <td className="py-1.5 pr-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: r.color }} />
                      <span className="truncate">{r.fundName}</span>
                    </span>
                  </td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{value > 0 ? `${((r.value / value) * 100).toFixed(0)}%` : "–"}</td>
                  <td className="py-1.5 pl-3 text-right tabular-nums text-ink-muted">
                    {invested > 0 ? `${((r.invested / invested) * 100).toFixed(0)}% in` : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {!preview && ranked.length > 1 && (
        <section className="dash-panel" aria-labelledby="d-facts">
          <h3 id="d-facts" className="dash-title">What your numbers say</h3>
          <ul className="mt-3 grid gap-3 text-sm @xl:grid-cols-3">
            <Fact label="Highest return so far" name={ranked[0].fundName} value={fmtPct(ranked[0].pct, 1)} tone={toneClass(ranked[0].pct)} />
            <Fact label="Lowest return so far" name={ranked.at(-1)!.fundName} value={fmtPct(ranked.at(-1)!.pct, 1)} tone={toneClass(ranked.at(-1)!.pct)} />
            <Fact label="Held the longest" name={rows[0].fundName} value={latest ? months(rows[0].firstDate, latest) : "–"} />
          </ul>
        </section>
      )}

      {!preview && (
        <section aria-labelledby="d-each">
          <h2 id="d-each" className="mb-3 text-lg">Holding by holding</h2>
          <ul className="dash-stories">
            {rows.map((r) => (
              <li key={r.fundKey} className="dash-story" style={{ "--swatch": r.color } as React.CSSProperties}>
                <div className="min-w-0">
                  <Link href={`/funds/${r.fundKey}`} className="font-semibold no-underline hover:underline">{r.fundName}</Link>
                  <span className="block text-xs text-muted-foreground">{r.category}</span>
                  <p className="mt-2 text-sm text-ink-2">
                    {fmtPkr(r.invested)} in from {fmtDate(r.firstDate)}
                    {r.withdrawn > 0 ? `, ${fmtPkr(r.withdrawn)} taken out` : ""}, worth{" "}
                    <strong className="font-semibold text-ink">{fmtPkr(r.value)}</strong> today
                    {latest ? `, ${months(r.firstDate, latest)} later` : ""}.
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{fmtUnits(r.units)} units at Rs {fmtPrice(r.price)}</p>
                </div>
                <dl className="grid shrink-0 grid-cols-[repeat(3,minmax(4.5rem,auto))] gap-4 sm:grid-cols-[repeat(3,6rem)] sm:text-right">
                  <Mini label="Profit" value={fmtSignedPkr(r.gain)} tone={toneClass(r.gain)} />
                  <Mini label="Return" value={fmtPct(r.pct, 1)} tone={toneClass(r.pct)} />
                  <Mini label="Per year" value={fmtPct(r.perYear, 1)} tone={toneClass(r.perYear)} />
                </dl>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Kpi({ label, value, sub, tone = "" }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="dash-kpi">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className={`mt-1 text-2xl font-bold tracking-tight tabular-nums @4xl:text-[1.75rem] ${tone}`}>{value}</dd>
      {sub && <dd className="mt-1 text-xs text-ink-2">{sub}</dd>}
    </div>
  );
}

function Mini({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`text-sm font-semibold tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

function Fact({ label, name, value, tone = "" }: { label: string; name: string; value: string; tone?: string }) {
  return (
    <li className="border-t border-rule pt-2">
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span className="block truncate font-semibold">{name}</span>
      <span className={`tabular-nums ${tone}`}>{value}</span>
    </li>
  );
}

function Swatches({ rows, extra }: { rows: Row[]; extra?: string }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
      {rows.map((r) => (
        <li key={r.fundKey} className="flex min-w-0 items-center gap-1.5">
          <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: r.color }} />
          <span className="max-w-[16rem] truncate">{r.fundName}</span>
        </li>
      ))}
      {extra && (
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t-[1.5px] border-dashed border-ink" />{extra}
        </li>
      )}
    </ul>
  );
}

function Empty() {
  return (
    <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">
      This chart appears once there are two days of prices.
    </div>
  );
}
