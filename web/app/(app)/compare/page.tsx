import { CompareChart } from "@/components/charts";
import { RANGE_TABS, Tabs } from "@/components/ui";
import { fmtPct, parseRange, rangeStart, toneClass } from "@/lib/format";
import { getDailySeries, getFunds } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Compare" };
const MAX_FUNDS = 6;

export default async function ComparePage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const sp = await searchParams;
  const funds = await getFunds();
  const range = parseRange(sp.range);
  const requested = [sp.f].flat().filter((v): v is string => typeof v === "string");
  // Colour follows the fund (its position in the full list), not its position in the selection.
  const selected = funds.filter((f) => requested.includes(f.fundKey)).slice(0, MAX_FUNDS);
  const qs = (r: string) => `/compare?range=${r}${selected.map((f) => `&f=${encodeURIComponent(f.fundKey)}`).join("")}`;

  let series: { key: string; name: string; slot: number; points: { date: string; value: number }[] }[] = [];
  if (selected.length > 0) {
    const latest = selected.map((f) => f.latestNavDate).sort().at(-1)!;
    const rows = await getDailySeries(selected.map((f) => f.fundKey), rangeStart(range, latest));
    // Rebase from the first date on which every selected fund has a price.
    const firstDates = selected.map((f) => rows.find((r) => r.fundKey === f.fundKey)?.date).filter(Boolean) as string[];
    const start = firstDates.length === selected.length ? firstDates.sort().at(-1)! : null;
    if (start) {
      series = selected.map((f, i) => {
        const own = rows.filter((r) => r.fundKey === f.fundKey && r.date >= start);
        const base = own[0]?.nav ?? 1;
        return { key: f.fundKey, name: f.fundName, slot: i, points: own.map((r) => ({ date: r.date, value: (r.nav / base) * 100 })) };
      });
    }
  }
  const categories = [...new Set(funds.map((f) => f.category))];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Compare funds</h1>
      <form className="card space-y-3" action="/compare">
        <input type="hidden" name="range" value={range} />
        <label className="label" htmlFor="f">Choose up to {MAX_FUNDS} funds (hold Ctrl or Cmd to pick several)</label>
        <select id="f" name="f" multiple size={8} className="field" defaultValue={selected.map((f) => f.fundKey)}>
          {categories.map((c) => (
            <optgroup key={c} label={c}>
              {funds.filter((f) => f.category === c).map((f) => (
                <option key={f.fundKey} value={f.fundKey}>{f.fundName}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <button className="btn">Compare</button>
      </form>

      {selected.length > 0 && (
        <section className="card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-medium">Growth of 100, same starting point</h2>
            <Tabs items={RANGE_TABS} current={range} hrefFor={qs} />
          </div>
          <CompareChart series={series} />
          {series.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Fund</th><th className="num">Ended at</th><th className="num">Change</th></tr></thead>
                <tbody>
                  {series.map((s) => {
                    const end = s.points.at(-1)?.value ?? 100;
                    return (
                      <tr key={s.key}>
                        <td>{s.name}</td>
                        <td className="num">{end.toFixed(1)}</td>
                        <td className={`num ${toneClass(end - 100)}`}>{fmtPct(end / 100 - 1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-ink-2">
            Each fund is set to 100 on the first day all of them have a price, so the lines show relative growth
            rather than unit prices. Price return only.
          </p>
        </section>
      )}
    </div>
  );
}
