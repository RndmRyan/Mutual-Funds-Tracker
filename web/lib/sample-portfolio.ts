import type { LocalTxn } from "@/lib/portfolio-types";

/**
 * What a first-time visitor sees before entering anything: five made-up purchases across different
 * kinds of fund, priced with real prices like any other entry. It is never written to storage, and
 * it disappears as soon as the visitor adds an investment of their own.
 */
export const SAMPLE_TXNS: LocalTxn[] = [
  { id: "5a3c0e10-0000-4000-8000-000000000001", fundKey: "meezan-gold-fund", type: "buy", date: "2025-10-22", amount: 25_000 },
  { id: "5a3c0e10-0000-4000-8000-000000000002", fundKey: "meezan-balanced-fund", type: "buy", date: "2025-11-03", amount: 120_000 },
  { id: "5a3c0e10-0000-4000-8000-000000000003", fundKey: "kse-meezan-index-fund", type: "buy", date: "2026-01-12", amount: 80_000 },
  { id: "5a3c0e10-0000-4000-8000-000000000004", fundKey: "meezan-energy-fund", type: "buy", date: "2026-03-02", amount: 75_000 },
  { id: "5a3c0e10-0000-4000-8000-000000000005", fundKey: "meezan-rozana-amdani-fund", type: "buy", date: "2026-05-04", amount: 80_000 },
];
