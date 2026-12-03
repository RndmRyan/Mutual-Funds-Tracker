"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { importTransactions } from "@/lib/actions";
import { PENDING_KEY, STORE_KEY, readList, writeList } from "@/lib/portfolio-types";

/** Signed in: save what was set aside before signing in, and offer to move browser-saved entries. */
export function BrowserImport() {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [busy, start] = useTransition();

  useEffect(() => {
    const pending = readList(PENDING_KEY);
    if (pending.length) {
      start(async () => {
        const r = await importTransactions(pending);
        writeList(PENDING_KEY, []);
        toast.success(r.imported === 1 ? "Saved to your account." : `${r.imported} saved to your account.`);
        router.refresh();
      });
    }
    setCount(readList(STORE_KEY).length); // eslint-disable-line react-hooks/set-state-in-effect -- storage exists only after mount
  }, [router]);

  if (count === 0) return null;
  const move = () => start(async () => {
    const r = await importTransactions(readList(STORE_KEY));
    writeList(STORE_KEY, []);
    setCount(0);
    toast.success(`${r.imported} moved to your account${r.skipped ? `, ${r.skipped} skipped` : ""}.`);
    router.refresh();
  });
  const dismiss = () => { writeList(STORE_KEY, []); setCount(0); };

  return (
    <div className="well flex flex-wrap items-center gap-3 p-4">
      <p className="mr-auto text-sm">
        {count === 1 ? "1 transaction is" : `${count} transactions are`} saved in this browser from before you signed in.
      </p>
      <Button variant="ghost" size="sm" onClick={dismiss} disabled={busy}>Clear from browser</Button>
      <Button size="sm" onClick={move} disabled={busy}>{busy ? "Moving…" : "Move to my account"}</Button>
    </div>
  );
}
