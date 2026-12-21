import Link from "next/link";
import { ArrowRight, BarChart3, LineChart, Lock, PieChart, ShieldCheck, Trophy, Wallet } from "lucide-react";
import { NavBoard } from "@/components/nav-board";
import { PortfolioDashboard } from "@/components/portfolio-dashboard";
import { ScreenPreview } from "@/components/screen-preview";
import { SuggestionBox } from "@/components/suggestion-box";
import { ThinkingOrb } from "@/components/thinking-orb";
import { Button } from "@/components/ui/button";
import { previewPortfolio } from "@/lib/actions";
import { SAMPLE_TXNS } from "@/lib/sample-portfolio";
import { getDailySeries, getFunds, getPipelineStats } from "@/lib/queries";

// Google's published test site key (always passes) stands in outside production.
const TEST_SITE_KEY = "6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI";
const WEEKS = 8;
// One familiar fund per category to start the chart with; the visitor changes it from the picker.
const STARTERS = ["Equity Funds", "Money Market Fund", "Fixed Income Funds", "Commodity Fund", "Balanced Fund"];

const FEATURES = [
  { icon: Wallet, title: "Invested and earned, at a glance", body: "What you put in, what it is worth today and your return per year, money-weighted." },
  { icon: BarChart3, title: "Profit by fund", body: "Which holding earned the most rupees and which one lost, side by side." },
  { icon: LineChart, title: "How each holding grew", body: "Every fund's line starts on the day you bought it, so you see your own path, not the fund's." },
  { icon: PieChart, title: "Where your money sits", body: "The share of today's value in each fund, next to the share you put in." },
];

const POINTS = [
  { icon: Lock, title: "Private by default", body: "No account needed. What you enter stays in your browser unless you sign in to keep it across devices." },
  { icon: ShieldCheck, title: "Real prices, checked", body: "Prices come from the fund manager's own daily price sheets, and each sheet is checked before it is shown." },
  { icon: Trophy, title: "Every fund, ranked", body: "See which funds rose most over a month or a year, then put any of them on one chart." },
];

export default async function Home() {
  const funds = (await getFunds()).filter((f) => f.isActive);
  const latest = funds.reduce((m, f) => (f.latestNavDate > m ? f.latestNavDate : m), "");
  const from = latest
    ? new Date(Date.parse(`${latest}T00:00:00Z`) - WEEKS * 7 * 86_400_000).toISOString().slice(0, 10)
    : "1900-01-01";
  const [points, stats, sample] = await Promise.all([
    getDailySeries(funds.map((f) => f.fundKey), from), getPipelineStats(), previewPortfolio(SAMPLE_TXNS).catch(() => null),
  ]);
  const initial = STARTERS.map(
    (c) => funds.filter((f) => f.category === c).sort((a, b) => b.nObservations - a.nObservations)[0]?.fundKey,
  ).filter((k): k is string => Boolean(k));
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || (process.env.NODE_ENV !== "production" ? TEST_SITE_KEY : null);

  return (
    <div className="space-y-24 md:space-y-32">
      <section className="hero">
        <div className="hero-blob hero-blob-a" aria-hidden />
        <div className="hero-blob hero-blob-b" aria-hidden />
        <ThinkingOrb className="hero-orb" />
        <div className="relative grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-12">
          <div>
            <p className="eyebrow">For Al Meezan mutual fund investors</p>
            <h1 className="mt-3 max-w-[18ch] text-[1.75rem] sm:text-4xl md:text-5xl">Your mutual funds, in plain sight</h1>
            <p className="mt-5 max-w-[46ch] text-lg text-ink-2">
              Tell InvestOptics what you invested and when. It prices every holding with real daily prices and
              shapes it into a dashboard: what you put in, what each fund earned, and how it grew.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="/portfolio" className="no-underline">Open my dashboard</Link>
              </Button>
              <Button asChild size="lg" variant="ghost">
                <Link href="/methodology" className="no-underline">How it works <ArrowRight aria-hidden className="size-4" /></Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-ink-muted">No account needed. Not financial advice.</p>
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-[13px] font-semibold text-ink-2">Fund prices, last eight weeks</p>
            <NavBoard
              funds={funds.map((f) => ({ fundKey: f.fundKey, fundName: f.fundName, category: f.category }))}
              points={points}
              initial={initial}
            />
          </div>
        </div>
      </section>

      {sample && sample.holdings.length > 0 && (
        <section aria-labelledby="preview-head" className="preview">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-end lg:gap-12">
            <div>
              <p className="eyebrow">Your dashboard</p>
              <h2 id="preview-head" className="mt-3 max-w-[18ch] text-3xl md:text-4xl">Your own numbers, given shape</h2>
            </div>
            <p className="max-w-[56ch] text-lg text-ink-2">
              We shape your data into a dashboard, so you can make your investment decisions with more
              visibility. Not a fund&apos;s advertised return: what your own rupees did, fund by fund, since the
              day you put them in.
            </p>
          </div>
          <ScreenPreview url="investoptics.vercel.app/portfolio">
            <div className="p-6"><PortfolioDashboard data={sample} preview /></div>
          </ScreenPreview>
          <ul className="-mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:-mt-12 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <li key={f.title} className="relative border-t border-ink pt-4">
                <f.icon aria-hidden className="size-5 text-brand" />
                <p className="mt-3 font-semibold">{f.title}</p>
                <p className="mt-1 text-sm text-ink-2">{f.body}</p>
              </li>
            ))}
          </ul>
          <div className="mt-10">
            <Button asChild size="lg">
              <Link href="/portfolio" className="no-underline">See it with a sample portfolio</Link>
            </Button>
          </div>
        </section>
      )}

      <section aria-label="Why InvestOptics" className="grid gap-6 md:grid-cols-3">
        {POINTS.map((p) => (
          <div key={p.title} className="well p-6">
            <p.icon aria-hidden className="size-5 text-brand" />
            <h2 className="mt-4 text-lg">{p.title}</h2>
            <p className="mt-2 text-sm text-ink-2">{p.body}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="built-head" className="built">
        <div className="max-w-[52ch]">
          <p className="eyebrow">Behind the numbers</p>
          <h2 id="built-head" className="mt-3 text-2xl md:text-3xl">Built from the fund manager&apos;s own emails</h2>
          <p className="mt-3 text-ink-2">
            Every working day a price sheet arrives by email. A scheduled pipeline reads it, checks it and loads it,
            so the prices here are the ones Al Meezan published.
          </p>
          <Button asChild variant="outline" className="mt-6">
            <Link href="/methodology" className="no-underline">Read more: how it works <ArrowRight aria-hidden className="size-4" /></Link>
          </Button>
        </div>
        <dl className="grid grid-cols-3 gap-4 self-end">
          {[
            [stats.emailsLoaded.toLocaleString("en"), "price emails read"],
            [stats.priceRows.toLocaleString("en"), "fund prices loaded"],
            [funds.length.toLocaleString("en"), "funds tracked"],
          ].map(([v, l]) => (
            <div key={l}>
              <dd className="text-2xl font-bold tracking-tight tabular-nums md:text-3xl">{v}</dd>
              <dt className="mt-1 text-[13px] text-muted-foreground">{l}</dt>
            </div>
          ))}
        </dl>
      </section>

      <SuggestionBox siteKey={siteKey} />
    </div>
  );
}
