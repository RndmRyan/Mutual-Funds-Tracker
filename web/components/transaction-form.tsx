"use client";

import { useActionState, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { addTransaction, checkTransaction, type FormState } from "@/lib/actions";
import type { LocalTxn } from "@/lib/portfolio-types";

export type FundOption = { fundKey: string; fundName: string; category: string };

const initial: FormState = { ok: false, message: null };

export function TransactionForm({
  funds, today, mode, onAdd,
}: { funds: FundOption[]; today: string; mode: "account" | "browser" | "memory"; onAdd?: (t: LocalTxn) => void }) {
  // Signed in: the server stores it. Otherwise the server only checks it and the browser keeps it.
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState(async (prev: FormState, data: FormData) => {
    const result = await (mode === "account" ? addTransaction : checkTransaction)(prev, data);
    if (result.ok) {
      if (result.txn) onAdd?.(result.txn);
      else toast.success(result.message ?? "Saved.");
      setFormKey((k) => k + 1); // remount to clear every field, the selects included
    }
    return result;
  }, initial);

  const categories = [...new Set(funds.map((f) => f.category))];
  return (
    <form key={formKey} action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
      <div className="grid gap-1.5 lg:col-span-2">
        <Label htmlFor="fundKey">Fund</Label>
        <Select name="fundKey" required>
          <SelectTrigger id="fundKey" className="w-full bg-background"><SelectValue placeholder="Choose a fund" /></SelectTrigger>
          <SelectContent className="max-h-80">
            {categories.map((c) => (
              <SelectGroup key={c}>
                <SelectLabel>{c}</SelectLabel>
                {funds.filter((f) => f.category === c).map((f) => (
                  <SelectItem key={f.fundKey} value={f.fundKey}>{f.fundName}</SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="type">Type</Label>
        <Select name="type" defaultValue="buy">
          <SelectTrigger id="type" className="w-full bg-background"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="buy">Invested (buy)</SelectItem>
            <SelectItem value="sell">Withdrew (sell)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="date">Date</Label>
        <Input id="date" name="date" type="date" required max={today} className="bg-background" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="amount">Amount (Rs)</Label>
        <Input id="amount" name="amount" type="number" inputMode="decimal" min="1" step="0.01" required
          placeholder="50000" className="bg-background" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="units">Units (optional)</Label>
        <Input id="units" name="units" type="number" inputMode="decimal" min="0" step="0.0001"
          placeholder="From your statement" className="bg-background" />
      </div>
      <div className="grid gap-1.5 sm:col-span-2 lg:col-span-5">
        <Label htmlFor="note">Note (optional)</Label>
        <Input id="note" name="note" maxLength={200} className="bg-background" />
      </div>
      <div className="flex items-end">
        <Button type="submit" className="w-full" disabled={pending}>{pending ? "Checking…" : "Add"}</Button>
      </div>
      {state.message && !state.ok && (
        <p role="alert" className="text-sm text-down sm:col-span-2 lg:col-span-6">{state.message}</p>
      )}
    </form>
  );
}
