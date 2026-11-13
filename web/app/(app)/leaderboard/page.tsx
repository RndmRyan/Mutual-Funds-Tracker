import Link from "next/link";
import { Tabs } from "@/components/ui";
import { fmtPct, fmtRatio, toneClass } from "@/lib/format";
import { getFunds, getLeaderboard } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Leaderboard" };

const WINDOWS = [
  { key: "1m", label: "1 month" }, { key: "3m", label: "3 months" }, { key: "6m", label: "6 months" },
  { key: "1y", label: "1 year" }, { key: "ytd", label: "This year" },
];

export default async function LeaderboardPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const sp = await searchParams;
  const window = WINDOWS.some((w) => w.key === sp.window) ? (sp.window as string) : "3m";
  const categories = [...new Set((await getFunds()).map((f) => f.category))];
  const category = typeof sp.category === "string" && categories.includes(sp.category) ? sp.category : null;
  const rows = await getLeaderboard(window, category);
  const href = (w: string, c: string | null) =>
    `/leaderboard?window=${w}${c ? `&category=${encodeURIComponent(c)}` : ""}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Leaderboard</h1>
      <div className="space-y-2">
        <Tabs items={WINDOWS} current={window} hrefFor={(k) => href(k, category)} />
        <Tabs
          items={[{ key: "all", label: "All categories" }, ...categories.map((c) => ({ key: c, label: c }))]}
          current={category ?? "all"}
          hrefFor={(k) => href(window, k === "all" ? null : k)}
        />
      </div>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? (
          <p className="text-sm text-ink-2">
            No fund has a full {WINDOWS.find((w) => w.key === window)?.label} of price history yet, so there is
            nothing to rank for this period.
          </p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th className="num">#</th><th>Fund</th><th className="num">Return</th>
                <th className="num">Volatility</th><th className="num">Risk-adjusted</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.fundKey}>
                  <td className="num text-muted">{category ? r.rankInCategory : r.rankOverall}</td>
                  <td>
                    <Link href={`/funds/${r.fundKey}`} className="hover:underline">{r.fundName}</Link>
                    <div className="text-xs text-muted">{r.category}</div>
                  </td>
                  <td className={`num ${toneClass(r.returnValue)}`}>{fmtPct(r.returnValue)}</td>
                  <td className="num">{r.volatility === null ? "–" : `${(r.volatility * 100).toFixed(1)}%`}</td>
                  <td className="num">{fmtRatio(r.sharpe)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-xs text-ink-2">
        Ranked by price return over the period. A ranking of past returns says nothing about which fund will do
        best next, and comparing across categories mixes very different levels of risk.
      </p>
    </div>
  );
}
