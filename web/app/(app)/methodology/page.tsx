import { requireUser } from "@/lib/session";

export const metadata = { title: "How it works" };

const SECTIONS: { title: string; body: string }[] = [
  {
    title: "Where the prices come from",
    body: "The fund manager emails a price sheet every business day. A scheduled job reads that email, keeps the untouched original, and extracts the price table. Nothing is typed in by hand.",
  },
  {
    title: "Checks before anything is shown",
    body: "Each sheet must contain a sensible number of funds with positive prices and no duplicates, otherwise it is rejected and an alert is sent. After loading, automated tests check for duplicate rows, missing days and implausible one-day jumps. If a test fails, the dashboard keeps the last good data and the strip at the top turns red.",
  },
  {
    title: "Your portfolio",
    body: "For every amount you enter, units are estimated from the fund's price on that date (offer price when buying, repurchase price when selling), unless you supply the exact units. Value is units held times the latest repurchase price. Annual return is money-weighted (XIRR), so it accounts for when each amount went in.",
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
    title: "Usage statistics",
    body: "To see which parts of the app are useful, it records which pages and controls are used: the page, the fund it concerned, the chart range chosen, and whether saving a transaction worked. Amounts are recorded only as a range (for example Rs 10k to 50k), never the exact figure. Events are stored under a random-looking code instead of your name, email or account id. Nothing is recorded if your browser's Do Not Track setting is on, and nothing is shared with third parties.",
  },
];

export default async function MethodologyPage() {
  await requireUser();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">How it works</h1>
      {SECTIONS.map((s) => (
        <section key={s.title} className="card">
          <h2 className="font-medium">{s.title}</h2>
          <p className="mt-2 text-sm text-ink-2">{s.body}</p>
        </section>
      ))}
      <p className="notice">
        <strong>Not financial advice.</strong> This is an educational data-engineering project. It does not
        recommend buying, holding or selling any fund.
      </p>
    </div>
  );
}
