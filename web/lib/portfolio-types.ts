import type { Backtest, Forecast, Holding, HoldingPoint, PortfolioPoint, Txn } from "@/lib/queries";

/** A transaction held in the visitor's browser (localStorage) rather than the database. */
export type LocalTxn = {
  id: string; fundKey: string; type: "buy" | "sell"; date: string; amount: number; units?: number; note?: string;
};

export const STORE_KEY = "fundlens.transactions.v1";
export const PENDING_KEY = "fundlens.pending.v1"; // set aside before "Sign in with Google and save"
export const CHOICE_KEY = "fundlens.storage-choice"; // "browser" in localStorage, "none" in sessionStorage

/** localStorage can be missing or full (private windows); never let that break the page. */
export function readList(key: string): LocalTxn[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function writeList(key: string, list: LocalTxn[]): boolean {
  try {
    if (list.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export type PortfolioData = {
  holdings: Holding[]; series: PortfolioPoint[]; byFund: HoldingPoint[]; txns: Txn[]; forecasts: Forecast[];
  backtests: Backtest[];
};

export const EMPTY_PORTFOLIO: PortfolioData = { holdings: [], series: [], byFund: [], txns: [], forecasts: [], backtests: [] };
