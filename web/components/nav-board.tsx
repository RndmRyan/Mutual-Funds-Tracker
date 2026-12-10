"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type BoardFund = { fundKey: string; fundName: string; category: string };
export type BoardPoint = { fundKey: string; date: string; nav: number };

const MAX_LINES = 8;
const SERIES = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `var(--series-${i})`);
const ts = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const day = (t: number) =>
  new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The signature of the home page: a fund picker above the last eight weeks of the chosen funds. */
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
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" aria-label="Choose funds for the chart">
              Choose funds ({selected.length} of {MAX_LINES})
              <ChevronDown aria-hidden className="size-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[min(22rem,calc(100vw-2rem))] p-2">
            <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter funds or categories"
              aria-label="Filter funds" className="mb-2 h-9" />
            <ul className="max-h-64 overflow-y-auto">
              {rows.map((f) => {
                const on = selected.includes(f.fundKey);
                return (
                  <li key={f.fundKey}>
                    <label className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-paper-2">
                      <Checkbox checked={on} onCheckedChange={() => toggle(f.fundKey)}
                        disabled={!on && selected.length >= MAX_LINES} className="mt-0.5" />
                      <span>
                        {f.fundName}
                        <span className="block text-xs text-muted-foreground">{f.category}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
              {rows.length === 0 && <li className="px-2 py-4 text-center text-sm text-muted-foreground">No fund matches.</li>}
            </ul>
            {selected.length >= MAX_LINES && (
              <p className="px-2 pt-2 text-xs text-muted-foreground">That is the most the chart can show. Remove one to add another.</p>
            )}
          </PopoverContent>
        </Popover>
        <ul className="flex min-w-0 flex-wrap gap-1.5" aria-label="Funds on the chart">
          {selected.map((key) => (
            <li key={key} onMouseEnter={() => setHovered(key)} onMouseLeave={() => setHovered(null)}
              className="flex max-w-full items-center gap-1.5 rounded-full border border-border bg-paper py-0.5 pl-2.5 pr-1 text-xs text-ink-2">
              <span aria-hidden className="inline-block h-0.5 w-3.5 shrink-0" style={{ background: slot(key) }} />
              <span className="truncate">{nameOf(key)}</span>
              <button type="button" onClick={() => toggle(key)} aria-label={`Remove ${nameOf(key)} from the chart`}
                className="grid size-5 shrink-0 place-items-center rounded-full hover:bg-paper-3">
                <X aria-hidden className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="well p-3">
        {selected.length === 0 || data.length < 2 ? (
          <div className="flex h-[340px] items-center justify-center text-sm text-muted-foreground">
            Choose a fund to draw its line.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={340}>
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
        <p className="mt-2 px-1 text-[13px] text-muted-foreground">
          Last eight weeks, as change since each fund&apos;s first price in the window.
        </p>
      </div>
    </div>
  );
}
