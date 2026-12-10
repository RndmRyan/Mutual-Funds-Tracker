"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { mergeFund, rebuildNow, undoMerge, type AdminResult } from "@/app/(admin)/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";

type Fund = { fund_key: string; fund_name: string; category: string | null };

const day = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function report(r: AdminResult) {
  (r.ok ? toast.success : toast.error)(r.message);
  return r.ok;
}

export function MergeButton({
  old, targets, readOnly,
}: { old: Fund & { first_date: string; last_date: string }; targets: Fund[]; readOnly: boolean }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string>("");
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const chosen = targets.find((t) => t.fund_key === target);
  const groups = Map.groupBy(targets, (t) => t.category ?? "Other");

  function reset(next: boolean) {
    setOpen(next);
    if (!next) { setTarget(""); setConfirming(false); }
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={readOnly}>Merge</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Merge {old.fund_name}</DialogTitle>
          <DialogDescription>
            {confirming ? "Check this before you confirm." : "Choose the listed fund this one was renamed to."}
          </DialogDescription>
        </DialogHeader>
        {!confirming ? (
          <Select value={target} onValueChange={setTarget}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Choose a fund" /></SelectTrigger>
            <SelectContent>
              {[...groups].map(([category, funds]) => (
                <SelectGroup key={category}>
                  <SelectLabel>{category}</SelectLabel>
                  {funds.map((f) => <SelectItem key={f.fund_key} value={f.fund_key}>{f.fund_name}</SelectItem>)}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="text-sm">
            Prices of <strong>{old.fund_name}</strong> from {day(old.first_date)} to {day(old.last_date)} will be shown
            under <strong>{chosen?.fund_name}</strong>. Where both have a price on the same date, {chosen?.fund_name}&apos;s
            own price is kept. {old.fund_name} will be hidden. Nothing is deleted; you can undo this.
          </p>
        )}
        <DialogFooter>
          {confirming ? (
            <>
              <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending}>Back</Button>
              <Button
                disabled={pending || readOnly}
                onClick={() => start(async () => { if (report(await mergeFund(old.fund_key, target))) reset(false); })}
              >
                Confirm merge
              </Button>
            </>
          ) : (
            <Button disabled={!chosen} onClick={() => setConfirming(true)}>Continue</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function UndoButton({ oldKey, readOnly }: { oldKey: string; readOnly: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="outline" disabled={pending || readOnly} onClick={() => start(async () => { report(await undoMerge(oldKey)); })}>
      Undo
    </Button>
  );
}

export function RebuildButton({
  label, configured, readOnly,
}: { label: string; configured: boolean; readOnly: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button disabled={pending || readOnly || !configured} onClick={() => start(async () => { report(await rebuildNow()); })}>
        {label}
      </Button>
      {!configured && <span className="text-sm text-muted-foreground">Set GITHUB_DISPATCH_TOKEN to enable this.</span>}
    </div>
  );
}
