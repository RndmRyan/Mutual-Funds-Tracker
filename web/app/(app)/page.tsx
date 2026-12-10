import Link from "next/link";
import { NavBoard } from "@/components/nav-board";
import { ProjectStory } from "@/components/project-story";
import { SuggestionBox } from "@/components/suggestion-box";
import { Button } from "@/components/ui/button";
import { getBacktests, getDailySeries, getFunds, getPipelineStats } from "@/lib/queries";

// Google's published test site key (always passes) stands in outside production.
const TEST_SITE_KEY = "6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI";
const WEEKS = 8;
// One familiar fund per category to start the chart with; the visitor changes it from the picker.
const STARTERS = ["Equity Funds", "Money Market Fund", "Fixed Income Funds", "Commodity Fund", "Balanced Fund"];

export default async function Home() {
  const funds = (await getFunds()).filter((f) => f.isActive);
  const latest = funds.reduce((m, f) => (f.latestNavDate > m ? f.latestNavDate : m), "");
  const from = latest
    ? new Date(Date.parse(`${latest}T00:00:00Z`) - WEEKS * 7 * 86_400_000).toISOString().slice(0, 10)
    : "1900-01-01";
  const [points, stats, backtests] = await Promise.all([
    getDailySeries(funds.map((f) => f.fundKey), from), getPipelineStats(), getBacktests(),
  ]);
  const initial = STARTERS.map(
    (c) => funds.filter((f) => f.category === c).sort((a, b) => b.nObservations - a.nObservations)[0]?.fundKey,
  ).filter((k): k is string => Boolean(k));
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || (process.env.NODE_ENV !== "production" ? TEST_SITE_KEY : null);

  return (
    <div className="space-y-24">
      <section className="hero">
        <div className="hero-blob hero-blob-a" aria-hidden />
        <div className="hero-blob hero-blob-b" aria-hidden />
        <div className="relative grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-12">
          <div>
            <h1 className="max-w-[16ch] text-4xl md:text-5xl">Al Meezan fund prices, every working day</h1>
            <p className="mt-4 max-w-[44ch] text-lg text-ink-2">
              Read from the daily price emails, checked, and charted. Add what you invested to see how it grew.
            </p>
            <Button asChild size="lg" className="mt-8">
              <Link href="/portfolio" className="no-underline">Track my investments</Link>
            </Button>
          </div>
          <NavBoard
            funds={funds.map((f) => ({ fundKey: f.fundKey, fundName: f.fundName, category: f.category }))}
            points={points}
            initial={initial}
          />
        </div>
      </section>
      <ProjectStory stats={stats} backtests={backtests} />
      <SuggestionBox siteKey={siteKey} />
    </div>
  );
}
