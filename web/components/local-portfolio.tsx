"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { PortfolioView, type Mode, type PortfolioData } from "@/components/portfolio-view";
import type { FundOption } from "@/components/transaction-form";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { Health } from "@/lib/queries";
import { previewPortfolio, signInToSave } from "@/lib/actions";
import { CHOICE_KEY, EMPTY_PORTFOLIO as EMPTY, PENDING_KEY, STORE_KEY, readList, writeList, type LocalTxn } from "@/lib/portfolio-types";
import { SAMPLE_TXNS } from "@/lib/sample-portfolio";
type Choice = "browser" | "none" | null;

function readChoice(): Choice {
  try {
    if (localStorage.getItem(CHOICE_KEY) === "browser") return "browser";
    if (sessionStorage.getItem(CHOICE_KEY) === "none") return "none";
  } catch { /* storage blocked: ask every time */ }
  return null;
}

/** A visitor's portfolio: transactions live in this browser, priced by the server on request. */
export function LocalPortfolio({ funds, today, health }: { funds: FundOption[]; today: string; health: Health | null }) {
  const [txns, setTxns] = useState<LocalTxn[] | null>(null);
  const [choice, setChoice] = useState<Choice>(null);
  const [asking, setAsking] = useState<LocalTxn | null>(null);
  const [priced, setPriced] = useState<{ data: PortfolioData; sample: boolean } | null>(null);
  const [error, setError] = useState(false);
  const [, startLoading] = useTransition();

  useEffect(() => {
    setTxns(readList(STORE_KEY)); // eslint-disable-line react-hooks/set-state-in-effect -- storage exists only after mount
    setChoice(readChoice());
  }, []);

  useEffect(() => {
    if (txns === null) return;
    startLoading(async () => {
      try {
        // No entries of their own yet: show the sample, priced the same way, but never stored.
        const data = await previewPortfolio(txns.length ? txns : SAMPLE_TXNS);
        setPriced({ data, sample: txns.length === 0 });
        setError(false);
      } catch {
        setError(true);
      }
    });
  }, [txns]);

  const commit = (next: LocalTxn[], keep: Choice) => {
    setTxns(next);
    if (keep === "browser" && !writeList(STORE_KEY, next)) toast.error("This browser would not save it (private window?). It is kept until you leave.");
  };

  const add = (t: LocalTxn) => {
    if (choice === null) return setAsking(t); // first save: ask where it should live
    commit([...(txns ?? []), t], choice);
    toast.success(choice === "browser" ? "Saved in this browser." : "Added, not saved.");
  };

  const answer = async (c: "browser" | "none" | "google") => {
    const t = asking!;
    setAsking(null);
    if (c === "google") {
      writeList(PENDING_KEY, [...readList(PENDING_KEY), t]);
      await signInToSave();
      return;
    }
    try {
      if (c === "browser") localStorage.setItem(CHOICE_KEY, "browser");
      else sessionStorage.setItem(CHOICE_KEY, "none");
    } catch { /* remembered for this page only */ }
    setChoice(c);
    commit([...(txns ?? []), t], c);
    toast.success(c === "browser" ? "Saved in this browser." : "Added, not saved.");
  };

  const remove = (id: string) => commit((txns ?? []).filter((t) => t.id !== id), choice);
  const sample = txns !== null && txns.length === 0;
  const mode: Mode = sample ? "sample" : choice === "browser" ? "browser" : "memory";

  // Never show the sample's numbers under the visitor's own label, or the other way round.
  const data = priced && priced.sample === sample ? priced.data : null;

  if (txns === null || (data === null && !error)) {
    return (
      <div className="space-y-6" aria-busy>
        <Skeleton className="h-9 w-56" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  return (
    <>
      <PortfolioView data={data ?? EMPTY} funds={funds} today={today} mode={mode} health={health} onAdd={add} onDelete={remove}
        banner={error ? <p role="alert" className="notice">Could not work out the values just now. Your entries are safe; reload to try again.</p> : null} />
      <Dialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Save this in your browser?</DialogTitle>
            <DialogDescription>
              The fund, date and amount stay on this device only, so anyone using this browser can see them. Sign in
              instead to keep them in your account across devices.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
            <Button variant="ghost" onClick={() => answer("none")}>No, do not save</Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => answer("google")}>Sign in with Google and save</Button>
              <Button onClick={() => answer("browser")}>Yes, save</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
