"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { amountBucket, txnAgeBucket } from "@/lib/analytics";
import { query } from "@/lib/db";
import { recordEvent } from "@/lib/events";
import { requireUser } from "@/lib/session";

export type FormState = { ok: boolean; message: string | null };

const optionalNumber = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.coerce.number().positive().max(1e12).optional(),
);

const TransactionInput = z.object({
  fundKey: z.string().min(1).max(200),
  type: z.enum(["buy", "sell"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  amount: z.coerce.number().positive("Amount must be more than zero").max(1e12),
  units: optionalNumber,
  note: z.string().max(200).optional(),
});

export async function addTransaction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = TransactionInput.safeParse({
    fundKey: formData.get("fundKey"), type: formData.get("type"), date: formData.get("date"),
    amount: formData.get("amount"), units: formData.get("units"),
    note: (formData.get("note") as string | null)?.trim() || undefined,
  });
  // Analytics records only that a save was rejected and why (a fixed code), never the input.
  const reject = async (error_code: string, message: string): Promise<FormState> => {
    await recordEvent(user.id, "transaction_rejected", { path: "/portfolio", error_code });
    return { ok: false, message };
  };
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return reject(`invalid_${String(issue?.path[0] ?? "form")}`, issue?.message ?? "Check the form and try again.");
  }
  const input = parsed.data;
  const today = new Date().toISOString().slice(0, 10);
  if (input.date > today) return reject("date_in_future", "The date cannot be in the future.");
  if (input.date < "1995-01-01") return reject("date_too_old", "That date is too far back.");

  const fund = await query(`select 1 from analytics.dim_fund where fund_key = $1 and is_current`, [input.fundKey]);
  if (fund.length === 0) return reject("unknown_fund", "Unknown fund.");

  await query(
    `insert into app.transactions (user_id, fund_key, txn_type, txn_date, amount_pkr, units, note)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [user.id, input.fundKey, input.type, input.date, input.amount, input.units ?? null, input.note ?? null],
  );
  await recordEvent(user.id, "transaction_added", {
    path: "/portfolio", fund_key: input.fundKey, txn_type: input.type,
    amount_bucket: amountBucket(input.amount), txn_age_bucket: txnAgeBucket(input.date, today),
    units_given: input.units !== undefined,
  });
  revalidatePath("/portfolio");
  return { ok: true, message: "Saved." };
}

export async function deleteTransaction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  // The user_id predicate is what stops one user deleting another's rows.
  const gone = await query(
    `delete from app.transactions where transaction_id = $1 and user_id = $2 returning 1`, [id.data, user.id],
  );
  if (gone.length > 0) await recordEvent(user.id, "transaction_deleted", { path: "/portfolio" });
  revalidatePath("/portfolio");
}
