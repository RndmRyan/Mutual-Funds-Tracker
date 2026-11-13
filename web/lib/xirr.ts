export type CashFlow = { date: string; amount: number }; // money out is negative

/**
 * Money-weighted annual return (XIRR): the single yearly rate that makes all the
 * dated cash flows net to zero. Solved by bisection, which cannot diverge.
 * Returns null when it is not meaningful (one-sided flows, or under 30 days).
 */
export function xirr(flows: CashFlow[]): number | null {
  if (flows.length < 2) return null;
  if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return null;
  const t0 = Math.min(...flows.map((f) => Date.parse(f.date)));
  const years = flows.map((f) => (Date.parse(f.date) - t0) / (365.25 * 86_400_000));
  if (Math.max(...years) < 30 / 365.25) return null;

  const npv = (rate: number) => flows.reduce((s, f, i) => s + f.amount / Math.pow(1 + rate, years[i]), 0);
  let lo = -0.999;
  let hi = 100;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (npv(lo) * npv(mid) <= 0) hi = mid;
    else lo = mid;
    if (hi - lo < 1e-7) break;
  }
  return (lo + hi) / 2;
}
