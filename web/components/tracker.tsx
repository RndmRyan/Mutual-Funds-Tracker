"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import type { ClientEventType, EventProps } from "@/lib/analytics";

type Tracked = { type: ClientEventType; props: EventProps };
type View = {
  path: string; fundKey?: string; category?: string; range?: string; window?: string; forecast: boolean; funds: string;
};

/** Reduce a URL to the few facts worth recording. Raw URLs never leave the browser. */
function describe(pathname: string, params: URLSearchParams): View {
  const fund = pathname.match(/^\/funds\/([^/]+)$/);
  const known = ["/portfolio", "/funds", "/compare", "/methodology", "/admin"];
  return {
    path: fund ? "/funds/[fundKey]" : known.includes(pathname) ? pathname : "/other",
    fundKey: fund ? decodeURIComponent(fund[1]) : undefined,
    category: params.get("category") ?? undefined,
    range: params.get("range") ?? undefined,
    window: params.get("window") ?? undefined, // the leaderboard's period, on /compare
    forecast: params.get("forecast") === "1",
    funds: params.getAll("f").sort().join("|"),
  };
}

const RANGES = new Set(["1m", "3m", "6m", "1y", "ytd", "all"]);
const cleanRange = (r?: string) => (r && RANGES.has(r) ? r : undefined);

/** Turn a navigation into events: a new page is a page view, a changed control is that control. */
function diff(prev: View | null, next: View): Tracked[] {
  const base: EventProps = { path: next.path, fund_key: next.fundKey };
  if (!prev || prev.path !== next.path || prev.fundKey !== next.fundKey) {
    return [{ type: "page_view", props: { ...base, category: next.category, range: cleanRange(next.range ?? next.window) } }];
  }
  const out: Tracked[] = [];
  if (prev.range !== next.range && cleanRange(next.range)) {
    out.push({ type: "range_selected", props: { ...base, range: cleanRange(next.range) } });
  }
  if (prev.window !== next.window && cleanRange(next.window)) {
    out.push({ type: "leaderboard_window_selected", props: { ...base, range: cleanRange(next.window) } });
  }
  if (prev.forecast !== next.forecast) out.push({ type: "forecast_toggled", props: { ...base, forecast_on: next.forecast } });
  if (prev.category !== next.category && next.category) {
    out.push({ type: "category_filtered", props: { ...base, category: next.category } });
  }
  if (prev.funds !== next.funds && next.funds) {
    out.push({ type: "compare_run", props: { ...base, fund_count: next.funds.split("|").length, range: cleanRange(next.range) } });
  }
  return out;
}

function send(events: Tracked[]) {
  if (events.length === 0) return;
  // Respect the browser's "do not track" setting: nothing is sent at all.
  if (navigator.doNotTrack === "1") return;
  const body = JSON.stringify({ events });
  // sendBeacon survives the page being closed; fetch(keepalive) is the fallback.
  if (!navigator.sendBeacon?.("/api/events", new Blob([body], { type: "application/json" }))) {
    void fetch("/api/events", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } })
      .catch(() => undefined);
  }
}

/** Mounted once in the signed-in layout. Renders nothing. */
export function Tracker() {
  const pathname = usePathname();
  const params = useSearchParams();
  const previous = useRef<View | null>(null);
  const errorsSent = useRef(0);

  useEffect(() => {
    const view = describe(pathname, new URLSearchParams(params.toString()));
    const events = diff(previous.current, view);
    if (previous.current === null && events[0]) {
      // First render after a full page load: attach device class and how long the load took.
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      events[0].props.device = window.innerWidth < 768 ? "mobile" : "desktop";
      if (nav && nav.duration > 0) events[0].props.load_ms = Math.round(nav.duration);
    }
    previous.current = view;
    send(events);
  }, [pathname, params]);

  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      if (errorsSent.current >= 3) return; // a broken page must not flood the pipeline
      errorsSent.current += 1;
      const name = (e.error instanceof Error ? e.error.name : "Error").replace(/[^A-Za-z]/g, "").slice(0, 60);
      send([{ type: "client_error", props: { path: previous.current?.path ?? "/other", error_code: name || "Error" } }]);
    };
    window.addEventListener("error", onError);
    return () => window.removeEventListener("error", onError);
  }, []);

  return null;
}
