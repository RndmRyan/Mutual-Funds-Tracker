"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { fmtPct, fmtPrice, toneClass } from "@/lib/format";

export type BoardFund = { fundKey: string; fundName: string; category: string; latestNav: number };
export type BoardPoint = { fundKey: string; date: string; nav: number };

const MAX_LINES = 8;
const SERIES = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `var(--series-${i})`);
const ts = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const day = (t: number) =>
  new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The signature of the home page: today's prices beside their last eight weeks. */
export function NavBoard({
  funds, points, initial,
}: { funds: BoardFund[]; points: BoardPoint[]; initial: string[] }) {
  const [selected, setSelected] = useState<string[]>(initial);
  const [filter, setFilter] = useState("");
  const [hovered, setHovered] = useState<string | null>(null);

  // Per fund: the window's points and its change over the window.
  const byFund = useMemo(() => {
    const m = new Map<string, BoardPoint[]>();
    for (const p of points) m.set(p.fundKey, [...(m.get(p.fundKey) ?? []), p]);
    return m;
  }, [points]);
  const change = (key: string) => {
    const s = byFund.get(key);
    return s && s.length > 1 ? s[s.length - 1].nav / s[0].nav - 1 : null;
  };

  const q = filter.trim().toLowerCase();
  const rows = q
    ? funds.filter((f) => f.fundName.toLowerCase().includes(q) || f.category.toLowerCase().includes(q))
    : funds;

  // Rebased to 0% at each fund's first price in the window, so cheap and dear funds share an axis.
  const data = useMemo(() => {
    const byDate = new Map<number, Record<string, number>>();
    for (const key of selected) {
      const s = byFund.get(key) ?? [];
      const base = s[0]?.nav;
      for (const p of s) {
        const t = ts(p.date);
        byDate.set(t, { ...(byDate.get(t) ?? { t }), [key]: (p.nav / base - 1) * 100 });
      }
    }
    return [...byDate.values()].sort((a, b) => a.t - b.t);
  }, [selected, byFund]);

  const toggle = (key: string) =>
    setSelected((s) => (s.includes(key) ? s.filter((k) => k !== key) : s.length >= MAX_LINES ? s : [...s, key]));
  const nameOf = (key: string) => funds.find((f) => f.fundKey === key)?.fundName ?? key;
  const slot = (key: string) => SERIES[selected.indexOf(key) % SERIES.length];

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section aria-labelledby="prices-head" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 id="prices-head" className="text-xl">Latest prices</h2>
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter funds or categories"
            aria-label="Filter funds" className="h-9 w-full sm:w-64" />
        </div>
        <div className="max-h-[440px] overflow-y-auto border-t border-ink">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-background">
              <tr className="border-b border-border text-left text-[13px] text-muted-foreground">
                <th className="w-8 py-2 pl-1 font-normal"><span className="sr-only">On chart</span></th>
                <th className="py-2 font-normal">Fund</th>
                <th className="py-2 text-right font-normal">NAV (Rs)</th>
                <th className="whitespace-nowrap py-2 pr-1 text-right font-normal">8 weeks</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => {
                const on = selected.includes(f.fundKey);
                const c = change(f.fundKey);
                return (
                  <tr key={f.fundKey} onMouseEnter={() => setHovered(f.fundKey)} onMouseLeave={() => setHovered(null)}
                    className={`border-b border-border transition-colors duration-100 ${on ? "bg-brand-soft/60" : "hover:bg-paper-2"}`}>
                    <td className="py-2 pl-1 align-top">
                      <Checkbox checked={on} onCheckedChange={() => toggle(f.fundKey)}
                        disabled={!on && selected.length >= MAX_LINES}
                        aria-label={`Show ${f.fundName} on the chart`}
                        className="mt-0.5 data-checked:border-brand data-checked:bg-brand"
                        style={on ? { borderColor: slot(f.fundKey), background: slot(f.fundKey) } : undefined} />
                    </td>
                    <td className="py-2 pr-2">
                      <Link href={`/funds/${f.fundKey}`} className="font-semibold no-underline hover:underline">
                        {f.fundName}
                      </Link>
                      <div className="text-xs text-muted-foreground">{f.category}</div>
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">{fmtPrice(f.latestNav)}</td>
                    <td className={`py-2 pr-1 text-right font-mono tabular-nums ${toneClass(c)}`}>{fmtPct(c, 1)}</td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={4} className="py-8 text-center text-muted-foreground">No fund matches “{filter}”.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="chart-head" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 id="chart-head" className="text-xl">Last eight weeks</h2>
          <p className="text-[13px] text-muted-foreground">
            Change since each fund&apos;s first price in the window. Tick up to {MAX_LINES} funds.
          </p>
        </div>
        <div className="well p-3">
          {selected.length === 0 || data.length < 2 ? (
            <div className="flex h-[400px] items-center justify-center text-sm text-muted-foreground">
              Tick a fund in the table to draw its line.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={day}
                  minTickGap={40} stroke="var(--axis)" tick={{ fill: "var(--ink-muted)", fontSize: 11 }} tickLine={false} />
                <YAxis width={48} axisLine={false} tickLine={false} tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
                  tickFormatter={(v) => `${Number(v).toFixed(1)}%`} />
                <Tooltip
                  contentStyle={{ background: "var(--paper)", border: "1px solid var(--rule)", borderRadius: 10, fontSize: 12 }}
                  labelFormatter={(t) => day(Number(t))}
                  formatter={(v, key) => [`${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}%`, nameOf(String(key))]}
                />
                {selected.map((key) => (
                  <Line key={key} dataKey={key} stroke={slot(key)} dot={false} connectNulls isAnimationActive={false}
                    strokeWidth={hovered === key ? 3 : 2} strokeOpacity={hovered && hovered !== key ? 0.3 : 1} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
          {selected.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-ink-2">
              {selected.map((key) => (
                <li key={key} className="flex items-center gap-1.5">
                  <span aria-hidden className="inline-block h-0.5 w-4" style={{ background: slot(key) }} />
                  {nameOf(key)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
