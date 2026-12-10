import Link from "next/link";
import { DataHealth, Tabs } from "@/components/blocks";
import { fmtDate, fmtPct, fmtPrice, toneClass } from "@/lib/format";
import { getFunds, getHealth } from "@/lib/queries";

export const metadata = { title: "Funds" };

export default async function FundsPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [funds, health] = await Promise.all([getFunds(), getHealth()]);
  const categories = [...new Set(funds.map((f) => f.category))];
  const raw = (await searchParams).category;
  const category = typeof raw === "string" && categories.includes(raw) ? raw : "all";
  const shown = funds.filter((f) => category === "all" || f.category === category);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Funds</h1>
      <DataHealth health={health} />
      <Tabs
        items={[{ key: "all", label: "All" }, ...categories.map((c) => ({ key: c, label: c }))]}
        current={category}
        hrefFor={(k) => (k === "all" ? "/funds" : `/funds?category=${encodeURIComponent(k)}`)}
      />
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>Fund</th><th className="num">Price (Rs)</th><th className="num">1M</th><th className="num">3M</th>
              <th className="num">1Y</th><th className="num">Volatility</th><th className="num">Worst fall</th>
              <th className="num">Updated</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((f) => (
              <tr key={f.fundKey}>
                <td>
                  <Link href={`/funds/${f.fundKey}`} className="hover:underline">{f.fundName}</Link>
                  <div className="text-xs text-muted-foreground">{f.category}{f.isActive ? "" : " · no longer listed"}</div>
                </td>
                <td className="num">{fmtPrice(f.latestNav)}</td>
                <td className={`num ${toneClass(f.ret1m)}`}>{fmtPct(f.ret1m)}</td>
                <td className={`num ${toneClass(f.ret3m)}`}>{fmtPct(f.ret3m)}</td>
                <td className={`num ${toneClass(f.ret1y)}`}>{fmtPct(f.ret1y)}</td>
                <td className="num">{f.volatility === null ? "–" : `${(f.volatility * 100).toFixed(1)}%`}</td>
                <td className="num">{f.maxDrawdown === null ? "–" : `${(f.maxDrawdown * 100).toFixed(1)}%`}</td>
                <td className="num text-ink-2">{fmtDate(f.latestNavDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-4 text-sm text-ink-2">No funds loaded yet.</p>}
      </div>
      <p className="text-xs text-ink-2">
        A dash means there is not enough price history yet to work that figure out honestly.
      </p>
    </div>
  );
}
