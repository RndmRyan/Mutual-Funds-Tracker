import Link from "next/link";
import { ProjectStory } from "@/components/project-story";
import { ThinkingOrb } from "@/components/thinking-orb";
import { getBacktests, getPipelineStats } from "@/lib/queries";

export const metadata = {
  title: "How it works",
  description: "How InvestOptics is built: an ELT pipeline from daily price emails to Postgres, dbt and a Next.js dashboard.",
};

const REPO = "https://github.com/RndmRyan/Mutual-Funds-Tracker";
const SKILLS = ["Python", "IMAP", "pandas", "PostgreSQL", "dbt", "SCD type 2", "scikit-learn", "GitHub Actions", "Next.js", "TypeScript"];

const NUMBERS: { title: string; body: string }[] = [
  {
    title: "Checks before anything is shown",
    body: "Each sheet must contain a sensible number of funds with positive prices and no duplicates, otherwise it is rejected and an alert is sent. After loading, automated tests check for duplicate rows, missing days and implausible one-day jumps. If a test fails, the site keeps the last good data and the strip above the portfolio turns amber.",
  },
  {
    title: "Your portfolio",
    body: "For every amount you enter, units are estimated from the fund's price on that date (offer price when buying, repurchase price when selling), unless you supply the exact units. Value is units held times the latest repurchase price. Return per year is money-weighted (XIRR), so it accounts for when each amount went in.",
  },
  {
    title: "Returns and risk",
    body: "Returns compare today's price with the price at the start of the period and are shown only when a price exists within a week of that start date. They are price returns: dividends paid out are not added back, which understates funds that distribute income. Volatility is the yearly spread of daily moves. Worst fall is the largest drop from a previous high. The risk-adjusted score is the 1-year return above the central bank policy rate, divided by volatility.",
  },
  {
    title: "The forecast",
    body: "A gradient-boosted quantile regression model looks at each fund's recent momentum and volatility and estimates a range for the price 30, 90 and 180 days ahead. It is tested on a recent period it never saw and scored against simply assuming the price does not change; that scorecard is shown wherever a forecast is. It is an experiment in applied statistics, not a view on where any fund is going.",
  },
  {
    title: "Privacy",
    body: "Visitors are not tracked, and their entries stay in their own browser. A portfolio is priced inside a database transaction that is always rolled back, so nothing a visitor types is stored.",
  },
  {
    title: "Usage statistics",
    body: "For people who sign in, the app records which pages and controls are used: the page, the fund it concerned, the chart range chosen, and whether saving a transaction worked. Amounts are recorded only as a range (for example Rs 10k to 50k), never the exact figure. Events are stored under a random-looking code instead of your name or email. Nothing is recorded if your browser's Do Not Track setting is on, and nothing is shared with third parties.",
  },
];

export default async function MethodologyPage() {
  const [stats, backtests] = await Promise.all([getPipelineStats(), getBacktests()]);
  return (
    <div className="space-y-24">
      <section className="hero hero-quiet">
        <div className="hero-blob hero-blob-a" aria-hidden />
        <ThinkingOrb className="method-orb" />
        <div className="relative">
          <p className="eyebrow">How it works</p>
          <h1 className="mt-3 max-w-[20ch] text-4xl md:text-5xl">From a daily email to your dashboard</h1>
          <p className="mt-5 max-w-[60ch] text-lg text-ink-2">
            InvestOptics is a personal data engineering project by{" "}
            <a href="https://rayyanzia.vercel.app" className="underline">Rayyan Zia</a>. It follows my own investing
            timeline, so it holds about a year of data. This page walks through the process: extraction, cleaning,
            modelling, testing and serving.
          </p>
          <ul className="mt-8 flex flex-wrap gap-2" aria-label="Tools used">
            {SKILLS.map((s, i) => (
              <li key={s} className="chip" style={{ "--i": i } as React.CSSProperties}>{s}</li>
            ))}
          </ul>
          <p className="mt-8 text-sm">
            <a href={REPO} className="underline">Source on GitHub</a>
            <span className="mx-2 text-ink-muted">·</span>
            <Link href="/portfolio" className="underline">Try the dashboard</Link>
          </p>
        </div>
      </section>

      <ProjectStory stats={stats} backtests={backtests} />

      <section aria-labelledby="numbers-head" className="reveal">
        <div className="story-head mb-6 grid gap-2 border-t border-ink pt-4 md:grid-cols-[8rem_minmax(0,1fr)]">
          <span className="text-3xl font-bold tracking-tight text-brand">06</span>
          <div className="min-w-0">
            <h2 id="numbers-head" className="text-2xl">How the numbers are worked out</h2>
            <p className="mt-2 max-w-[62ch] text-ink-2">The rules behind every figure on the site.</p>
          </div>
        </div>
        <div className="grid gap-4 md:ml-32 md:grid-cols-2">
          {NUMBERS.map((s) => (
            <div key={s.title} className="card reveal">
              <h3 className="text-base">{s.title}</h3>
              <p className="mt-2 text-sm text-ink-2">{s.body}</p>
            </div>
          ))}
        </div>
        <p className="notice mt-8 md:ml-32">
          <strong>Not financial advice.</strong> This is an educational data engineering project. It does not
          recommend buying, holding or selling any fund.
        </p>
      </section>
    </div>
  );
}
