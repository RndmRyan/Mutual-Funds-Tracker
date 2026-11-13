"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query } from "@/lib/db";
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
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }
  const input = parsed.data;
  const today = new Date().toISOString().slice(0, 10);
  if (input.date > today) return { ok: false, message: "The date cannot be in the future." };
  if (input.date < "1995-01-01") return { ok: false, message: "That date is too far back." };

  const fund = await query(`select 1 from analytics.dim_fund where fund_key = $1 and is_current`, [input.fundKey]);
  if (fund.length === 0) return { ok: false, message: "Unknown fund." };

  await query(
    `insert into app.transactions (user_id, fund_key, txn_type, txn_date, amount_pkr, units, note)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [user.id, input.fundKey, input.type, input.date, input.amount, input.units ?? null, input.note ?? null],
  );
  revalidatePath("/portfolio");
  return { ok: true, message: "Saved." };
}

export async function deleteTransaction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  // The user_id predicate is what stops one user deleting another's rows.
  await query(`delete from app.transactions where transaction_id = $1 and user_id = $2`, [id.data, user.id]);
  revalidatePath("/portfolio");
}
