"use client";

import { useActionState, useEffect, useRef } from "react";
import { addTransaction, type FormState } from "@/lib/actions";

const initial: FormState = { ok: false, message: null };

export function TransactionForm({
  funds, today,
}: { funds: { fundKey: string; fundName: string; category: string }[]; today: string }) {
  const [state, action, pending] = useActionState(addTransaction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  const categories = [...new Set(funds.map((f) => f.category))];
  return (
    <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <div className="lg:col-span-2">
        <label className="label" htmlFor="fundKey">Fund</label>
        <select id="fundKey" name="fundKey" required className="field" defaultValue="">
          <option value="" disabled>Choose a fund…</option>
          {categories.map((c) => (
            <optgroup key={c} label={c}>
              {funds.filter((f) => f.category === c).map((f) => (
                <option key={f.fundKey} value={f.fundKey}>{f.fundName}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="type">Type</label>
        <select id="type" name="type" className="field" defaultValue="buy">
          <option value="buy">Invested (buy)</option>
          <option value="sell">Withdrew (sell)</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="date">Date</label>
        <input id="date" name="date" type="date" required max={today} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="amount">Amount (Rs)</label>
        <input id="amount" name="amount" type="number" inputMode="decimal" min="1" step="0.01" required
          className="field" placeholder="50000" />
      </div>
      <div>
        <label className="label" htmlFor="units">Units (optional)</label>
        <input id="units" name="units" type="number" inputMode="decimal" min="0" step="0.0001" className="field"
          placeholder="From your statement" />
      </div>
      <div className="sm:col-span-2 lg:col-span-5">
        <label className="label" htmlFor="note">Note (optional)</label>
        <input id="note" name="note" maxLength={200} className="field" />
      </div>
      <div className="flex items-end">
        <button className="btn w-full" disabled={pending}>{pending ? "Saving…" : "Add"}</button>
      </div>
      {state.message && (
        <p role="status" className={`text-sm sm:col-span-2 lg:col-span-6 ${state.ok ? "text-up" : "text-down"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
