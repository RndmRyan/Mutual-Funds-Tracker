"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * The leaderboard doubles as the fund picker: each row has a checkbox named "f", and this form
 * counts them, caps them at `max`, and submits a plain GET to /compare (so it works without JS too).
 */
export function CompareForm({
  max, initial, children, hidden,
}: { max: number; initial: number; children: React.ReactNode; hidden: Record<string, string> }) {
  const [count, setCount] = useState(initial);

  const onChange = (e: React.FormEvent<HTMLFormElement>) => {
    const box = e.target as HTMLInputElement;
    if (box.name !== "f") return;
    const checked = e.currentTarget.querySelectorAll<HTMLInputElement>('input[name="f"]:checked').length;
    if (checked > max) {
      box.checked = false;
      toast(`Up to ${max} funds fit on one chart. Untick one to add another.`);
      return;
    }
    setCount(checked);
  };

  return (
    <form action="/compare" onChange={onChange} className="relative">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="compare-bar">
        <p className="text-sm text-ink-2" aria-live="polite">
          {count === 0 ? "Tick two or more funds to compare." : `${count} of ${max} selected`}
        </p>
        <Button type="submit" disabled={count < 2}>Compare{count >= 2 ? ` ${count} funds` : ""}</Button>
      </div>
    </form>
  );
}
