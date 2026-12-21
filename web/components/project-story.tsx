import { CountUp } from "@/components/count-up";
import { fmtDate } from "@/lib/format";
import type { Backtest, PipelineStats } from "@/lib/queries";

const STAGES = [
  { name: "Inbox", tool: "Gmail", what: "Al Meezan emails the day's prices to a personal mailbox." },
  { name: "Schedule", tool: "GitHub Actions", what: "A scheduled job runs every other day and catches up on anything it missed." },
  { name: "Extract", tool: "Python, IMAP", what: "Reads new price emails, read-only, and keeps the original." },
  { name: "Clean", tool: "BeautifulSoup, pandas", what: "Turns the HTML table into typed rows and checks them." },
  { name: "Model", tool: "dbt on Postgres (Neon)", what: "Staging, a type 2 fund dimension, daily facts, marts and 55 tests." },
  { name: "Serve", tool: "Next.js on Vercel", what: "InvestOptics, reading the marts directly." },
];

const STACK = [
  ["Python 3, pandas", "extract, parse, validate, load"],
  ["BeautifulSoup, pdfplumber", "the email HTML, and the saved PDF printouts used as a reference"],
  ["PostgreSQL on Neon", "raw, staging, analytics, app and ml schemas in one serverless database"],
  ["dbt Core", "every transformation and data test, versioned in git"],
  ["scikit-learn", "quantile gradient boosting for the experimental forecast, with a back-test"],
  ["GitHub Actions", "CI on every push, and the scheduled pipeline"],
  ["Next.js, TypeScript, shadcn/ui", "this site, server-rendered on Vercel"],
  ["Auth.js", "optional Google sign-in to keep a portfolio across devices"],
];

const LAYOUTS = [
  {
    when: "Oct 2025 to Aug 2026",
    what: "Category headings sit on a purple band, not in bold, and one heading row is never closed, so its funds nest inside it.",
  },
  { when: "Sep 2026", what: "The table header changes from “Funds Category” to “Funds”. Every email in the month is rejected." },
  {
    when: "Oct 2026 onwards",
    what: "Price columns drop “(Rs.)”, dates switch to “15 Jun 2009”, and sub-groups move onto a grey band.",
  },
];

const FIX = [
  ["Keep what failed", "A rejected email is stored whole, with the reason, instead of being dropped."],
  ["Group the reasons", "Three error messages explained all 271 rejections, one per layout change."],
  ["Fix and prove it", "The parser was changed and re-run on every stored email, then checked against the PDF printouts: same funds, categories and prices on every shared date."],
  ["Fill the gap", "The next run reads back to the last statement that loaded, so the missed weeks fill in on their own."],
];

const RAW_CELLS = ["Meezan Cash Fund", "Jun 15, 2009", "Oct 20, 2025", "", "", "52.8789*", "9.11%"];
const CLEAN = [
  ["fund_name", "Meezan Cash Fund"],
  ["category", "Money Market Fund (from the purple band above it)"],
  ["launch_date", "2009-06-15"],
  ["validity_date", "2025-10-20"],
  ["nav_rs", "52.8789"],
  ["load_marker", "nav_rs* (footnote kept, not lost)"],
  ["return_mtd_pct", "9.11"],
];

const CLEANING = [
  "Find the header by its text, not its position, and expand merged cells so columns line up.",
  "Read categories and sub-groups from the rows between funds.",
  "Split footnote marks off prices and names, and keep them in their own column.",
  "Parse both date spellings and percentages into types, into one pandas DataFrame with a fixed column order.",
  "Gate the statement: prices positive, 30 to 80 funds, every fund in a category, no duplicate names.",
  "Land rows exactly as printed; dbt then types, de-duplicates and maps renamed funds to one key.",
];

type Layer = { name: string; note: string; tables: [string, string][] };
const LAYERS: Layer[] = [
  {
    name: "Raw", note: "Landing, never edited",
    tables: [
      ["raw.statements", "One row per email, with the original bytes and when it arrived."],
      ["raw.nav_quotes", "Each row exactly as printed, so the fund name and category repeat on every line. Kept this way so any email can be parsed again."],
    ],
  },
  {
    name: "Staging", note: "A view",
    tables: [["stg_nav_quotes", "Typed, renamed funds mapped to one key, one row per fund per date."]],
  },
  {
    name: "Marts", note: "Tables",
    tables: [
      ["dim_fund", "One row per fund, and per version when its name or category changed, with valid-from and valid-to dates."],
      ["fct_nav", "One row per fund per price date: fund key, date, NAV, buy price, sell price, daily return."],
      ["fct_nav_daily", "The same series with weekends and holidays filled forward, for charts."],
    ],
  },
];

const SIDE = [
  ["app", "Users, transactions, suggestions, fund merges."],
  ["ml", "Forecasts and their back-tests."],
];

const WHY = [
  ["Normalisation", "A fund's name and category depend on the fund, not on the date. Storing them on every price row repeats them about 280 times a year per fund (a partial dependency, which second and third normal form rule out). They live once in dim_fund instead."],
  ["Star schema", "In warehouse terms this is a star: one fact table of prices keyed by fund and date, joined to a fund dimension."],
  ["Why raw stays wide", "The landing table copies the sheet as printed on purpose. It is the audit trail; tidiness starts in dbt."],
  ["History of names", "dim_fund is a type 2 slowly changing dimension built from the data itself, so a rename keeps the old name for the dates it was printed."],
];

function Head({ n, title, children }: { n: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="story-head mb-6 grid gap-2 border-t border-ink pt-4 md:grid-cols-[8rem_minmax(0,1fr)]">
      <span className="text-3xl font-bold tracking-tight text-brand">{n}</span>
      <div className="min-w-0">
        <h2 className="text-2xl">{title}</h2>
        {children && <p className="mt-2 max-w-[62ch] text-ink-2">{children}</p>}
      </div>
    </div>
  );
}

export function ProjectStory({ stats, backtests }: { stats: PipelineStats; backtests: Backtest[] }) {
  const thirty = backtests.find((b) => b.horizonDays === 30 && b.maeModel !== null);
  const figures = [
    { label: "price emails loaded", value: stats.emailsLoaded },
    { label: "rejected and kept for replay", value: stats.emailsRejected },
    { label: "fund price rows", value: stats.priceRows },
  ];

  return (
    <div className="space-y-24">
      <section aria-labelledby="story-head" className="reveal">
        <h2 id="story-head" className="max-w-[22ch] text-3xl md:text-4xl">The pipeline, end to end</h2>
        <p className="mt-3 max-w-[60ch] text-lg text-ink-2">
          Six stages, all automated. A light runs through them in order, the way a day&apos;s price sheet does.
        </p>

        <div className="flow mt-10" aria-hidden><span /><span /><span /></div>
        <ol className="pipeline mt-3 grid gap-3 md:grid-cols-3 lg:grid-cols-6">
          {STAGES.map((s, i) => (
            <li key={s.name} className="pipeline-stage" style={{ "--i": i } as React.CSSProperties}>
              <span className="text-2xl font-bold tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <span className="mt-3 block font-bold">{s.name}</span>
              <span className="block text-[13px] font-semibold text-brand">{s.tool}</span>
              <span className="mt-2 block text-[13px] leading-snug text-ink-2">{s.what}</span>
            </li>
          ))}
        </ol>

        <dl className="figures mt-6">
          {figures.map((f) => (
            <div key={f.label}>
              <dd className="text-3xl font-bold tracking-tight tabular-nums md:text-4xl"><CountUp value={f.value} /></dd>
              <dt className="mt-1 text-[13px] text-muted-foreground">{f.label}</dt>
            </div>
          ))}
          <div>
            <dd className="text-lg font-bold tracking-tight tabular-nums">{fmtDate(stats.firstStatement)} to {fmtDate(stats.lastStatement)}</dd>
            <dt className="mt-1 text-[13px] text-muted-foreground">first and latest statement</dt>
          </div>
        </dl>
      </section>

      <section aria-label="The stack" className="reveal">
        <Head n="01" title="The stack, and why each piece is there" />
        <ul className="border-t border-ink md:ml-32">
          {STACK.map(([tool, why]) => (
            <li key={tool} className="grid gap-1 border-b border-border py-3 sm:grid-cols-[16rem_minmax(0,1fr)]">
              <span className="font-semibold">{tool}</span>
              <span className="text-ink-2">{why}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Challenge" className="reveal">
        <Head n="02" title="One year, three email layouts">
          The fund manager changed the email twice in a year without notice. The parser rejected each new layout
          instead of guessing, which is what kept wrong prices out.
        </Head>
        <ol className="timeline border-t border-ink md:ml-32">
          {LAYOUTS.map((l, i) => (
            <li key={l.when} className="grid gap-1 border-b border-border py-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-baseline sm:gap-4">
              <span className="font-semibold">Layout {i + 1}, {l.when}</span>
              <span className="text-ink-2">{l.what}</span>
              <span className="tag tag-in justify-self-start">handled</span>
            </li>
          ))}
        </ol>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4 md:ml-32">
          {FIX.map(([title, body], i) => (
            <li key={title} className="border-t border-border pt-3">
              <span className="text-2xl font-bold tabular-nums">{i + 1}</span>
              <span className="mt-1 block font-semibold">{title}</span>
              <span className="mt-1 block text-sm text-ink-2">{body}</span>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-ink-2 md:ml-32">
          {stats.emailsRejected > 0
            ? `${stats.emailsRejected} emails stay rejected on purpose: partial sheets sent around year ends, with whole categories missing.`
            : "No emails are currently rejected."}
        </p>
      </section>

      <section aria-label="Data cleaning" className="reveal">
        <Head n="03" title="From an email table to a clean row">
          One real row from a price email, before and after.
        </Head>
        <div className="grid gap-6 md:ml-32 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-2 text-[13px] text-muted-foreground">As printed in the email</p>
            <div className="overflow-x-auto rounded-xl border border-border bg-paper-2 p-3">
              <table className="font-mono text-xs">
                <tbody>
                  <tr className="text-ink-muted">
                    {RAW_CELLS.map((c, i) => (
                      <td key={i} className="border border-border px-2 py-1 whitespace-nowrap">{c || " "}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-[13px] text-muted-foreground">As loaded, one typed record</p>
            <dl className="border-t border-ink text-sm">
              {CLEAN.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[9rem_minmax(0,1fr)] border-b border-border py-1.5">
                  <dt className="font-mono text-xs leading-5 text-ink-2">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <ol className="mt-8 list-decimal space-y-2 pl-5 text-ink-2 md:ml-32">
          {CLEANING.map((c) => <li key={c}>{c}</li>)}
        </ol>
      </section>

      <section aria-label="Data model" className="reveal">
        <Head n="04" title="How the data is stored">
          Every email lands untouched, then dbt reshapes it into two kinds of table: one that describes each fund,
          and one that holds its prices.
        </Head>
        <div className="md:ml-32">
          <ol className="grid gap-3 lg:grid-cols-[repeat(3,minmax(0,1fr))] lg:gap-0">
            {LAYERS.map((l, i) => (
              <li key={l.name} className="relative lg:pr-6">
                <div className="h-full rounded-xl border border-border bg-paper-2 p-4">
                  <p className="font-bold">{l.name}</p>
                  <p className="text-[13px] text-brand">{l.note}</p>
                  <dl className="mt-3 space-y-3">
                    {l.tables.map(([t, d]) => (
                      <div key={t}>
                        <dt className="font-mono text-xs font-semibold">{t}</dt>
                        <dd className="mt-0.5 text-[13px] leading-snug text-ink-2">{d}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {i < LAYERS.length - 1 && (
                  <span aria-hidden className="absolute right-0 top-1/2 hidden -translate-y-1/2 text-xl text-brand lg:block">→</span>
                )}
              </li>
            ))}
          </ol>
          <p className="my-3 text-sm text-ink-2"><span aria-hidden className="text-brand">↓ </span>The marts also feed two more schemas.</p>
          <dl className="grid gap-3 sm:grid-cols-2">
            {SIDE.map(([t, d]) => (
              <div key={t} className="rounded-xl border border-border p-4">
                <dt className="font-mono text-xs font-semibold">{t}</dt>
                <dd className="mt-0.5 text-[13px] leading-snug text-ink-2">{d}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-10 text-lg">Why it is split</h3>
          <ul className="mt-3 border-t border-ink">
            {WHY.map(([k, v]) => (
              <li key={k} className="grid gap-1 border-b border-border py-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                <span className="font-semibold">{k}</span>
                <span className="text-ink-2">{v}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-label="Operations" className="reveal">
        <Head n="05" title="Running it">
          Nothing runs on a laptop. GitHub runs the job, Neon holds the data, Vercel serves the site.
        </Head>
        <ul className="border-t border-ink md:ml-32">
          {[
            ["Schedule", "10:00 Pakistan time on even dates. Price emails land between 21:00 and 07:00, and each run reads back to the last loaded sheet, so nothing is skipped."],
            ["Safe re-runs", "Each email is keyed by a hash of its content, so reading it twice changes nothing."],
            ["Alerts", "A Telegram message when a sheet is rejected or the data falls behind."],
            ["Tests", "Parser unit tests and dbt data tests run in CI before anything deploys."],
            ["Forecast", thirty
              ? `Retrained after each load. Its 30-day error is ${(thirty.maeModel! * 100).toFixed(1)}% against ${(thirty.maeNaive! * 100).toFixed(1)}% for “no change”, and the site shows that.`
              : "Retrained after each load, and skipped while history is too short."],
            ["Last successful run", stats.lastRunAt ? fmtDate(stats.lastRunAt) : "none yet"],
          ].map(([k, v]) => (
            <li key={k} className="grid gap-1 border-b border-border py-3 sm:grid-cols-[16rem_minmax(0,1fr)]">
              <span className="font-semibold">{k}</span>
              <span className="text-ink-2">{v}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
