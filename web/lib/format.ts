const pkr = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 });
const price = new Intl.NumberFormat("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const units = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 4 });

export const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export const fmtPkr = (v: number | null) => (v === null ? "–" : `Rs ${pkr.format(v)}`);
/** A gain or loss in rupees: "+Rs 1,200", "−Rs 300", "Rs 0". */
export const fmtSignedPkr = (v: number | null) =>
  v === null ? "–" : Math.round(v) === 0 ? "Rs 0" : `${v > 0 ? "+" : "−"}Rs ${pkr.format(Math.abs(v))}`;
export const fmtPrice = (v: number | null) => (v === null ? "–" : price.format(v));
export const fmtUnits = (v: number | null) => (v === null ? "–" : units.format(v));
export const fmtPct = (v: number | null, digits = 2) =>
  v === null ? "–" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(digits)}%`;
export const fmtRatio = (v: number | null) => (v === null ? "–" : v.toFixed(2));

export function fmtDate(iso: string | null): string {
  if (!iso) return "–";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
}

export const toneClass = (v: number | null) =>
  v === null || v === 0 ? "" : v > 0 ? "text-up" : "text-down";

export const RANGES = { "1m": 30, "3m": 91, "6m": 182, "1y": 365, all: null } as const;
export type RangeKey = keyof typeof RANGES;
export const parseRange = (v: unknown, fallback: RangeKey = "1y"): RangeKey =>
  typeof v === "string" && v in RANGES ? (v as RangeKey) : fallback;

export function rangeStart(range: RangeKey, latestIso: string): string {
  const days = RANGES[range];
  if (days === null) return "1900-01-01";
  const t = Date.parse(`${latestIso}T00:00:00Z`) - days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}
