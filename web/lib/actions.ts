"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { devLoginEnabled, signIn } from "@/auth";
import { amountBucket, txnAgeBucket } from "@/lib/analytics";
import { query, withRollback } from "@/lib/db";
import { recordEvent } from "@/lib/events";
import { loadPortfolio, type LocalTxn, type PortfolioData } from "@/lib/portfolio";
import { getUser, requireUser } from "@/lib/session";

export type FormState = { ok: boolean; message: string | null; txn?: LocalTxn };

const MAX_BROWSER_TXNS = 300;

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
type TxnInput = z.infer<typeof TransactionInput>;

type Checked = { ok: true; input: TxnInput } | { ok: false; code: string; message: string };

/** The one set of rules for a transaction, wherever it will be kept. */
async function check(raw: unknown, knownFunds?: Set<string>): Promise<Checked> {
  const parsed = TransactionInput.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, code: `invalid_${String(issue?.path[0] ?? "form")}`, message: issue?.message ?? "Check the form and try again." };
  }
  const input = parsed.data;
  const today = new Date().toISOString().slice(0, 10);
  if (input.date > today) return { ok: false, code: "date_in_future", message: "The date cannot be in the future." };
  if (input.date < "1995-01-01") return { ok: false, code: "date_too_old", message: "That date is too far back." };
  const funds = knownFunds ?? (await currentFunds());
  if (!funds.has(input.fundKey)) return { ok: false, code: "unknown_fund", message: "Unknown fund." };
  return { ok: true, input };
}

async function currentFunds(): Promise<Set<string>> {
  const rows = await query(`select fund_key from analytics.dim_fund where is_current`);
  return new Set(rows.map((r) => r.fund_key as string));
}

const fromForm = (f: FormData) => ({
  fundKey: f.get("fundKey"), type: f.get("type"), date: f.get("date"), amount: f.get("amount"),
  units: f.get("units"), note: (f.get("note") as string | null)?.trim() || undefined,
});

async function insert(userId: string, t: TxnInput, run = query) {
  await run(
    `insert into app.transactions (user_id, fund_key, txn_type, txn_date, amount_pkr, units, note)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [userId, t.fundKey, t.type, t.date, t.amount, t.units ?? null, t.note ?? null],
  );
}

/** Signed in: validate and store. */
export async function addTransaction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const result = await check(fromForm(formData));
  // Analytics records only that a save was rejected and why (a fixed code), never the input.
  if (!result.ok) {
    await recordEvent(user.id, "transaction_rejected", { path: "/portfolio", error_code: result.code });
    return { ok: false, message: result.message };
  }
  const input = result.input;
  await insert(user.id, input);
  await recordEvent(user.id, "transaction_added", {
    path: "/portfolio", fund_key: input.fundKey, txn_type: input.type,
    amount_bucket: amountBucket(input.amount), txn_age_bucket: txnAgeBucket(input.date, new Date().toISOString().slice(0, 10)),
    units_given: input.units !== undefined,
  });
  revalidatePath("/portfolio");
  return { ok: true, message: "Saved." };
}

/** Not signed in: validate only. The browser keeps the transaction. */
export async function checkTransaction(_prev: FormState, formData: FormData): Promise<FormState> {
  const result = await check(fromForm(formData));
  if (!result.ok) return { ok: false, message: result.message };
  return { ok: true, message: "Added.", txn: { id: randomUUID(), ...result.input } };
}

/** Price a visitor's browser-held transactions with the warehouse views, storing nothing. */
export async function previewPortfolio(list: LocalTxn[]): Promise<PortfolioData> {
  const funds = await currentFunds();
  const valid: LocalTxn[] = [];
  for (const t of (Array.isArray(list) ? list : []).slice(0, MAX_BROWSER_TXNS)) {
    const id = z.string().uuid().safeParse(t?.id);
    const result = await check(t, funds);
    if (id.success && result.ok) valid.push({ id: id.data, ...result.input });
  }
  if (valid.length === 0) return loadPortfolio(null);
  return withRollback(async (run) => {
    const [{ user_id: visitor }] = await run(
      `insert into app.users (provider, provider_sub) values ('browser', $1) returning user_id`, [randomUUID()],
    );
    for (const t of valid) {
      await run(
        `insert into app.transactions (transaction_id, user_id, fund_key, txn_type, txn_date, amount_pkr, units, note)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [t.id, visitor, t.fundKey, t.type, t.date, t.amount, t.units ?? null, t.note ?? null],
      );
    }
    return loadPortfolio(visitor, run);
  });
}

/** After signing in: copy browser-held transactions into the account. */
export async function importTransactions(list: LocalTxn[]): Promise<{ imported: number; skipped: number }> {
  const user = await requireUser();
  const funds = await currentFunds();
  let imported = 0, skipped = 0;
  for (const t of (Array.isArray(list) ? list : []).slice(0, MAX_BROWSER_TXNS)) {
    const result = await check(t, funds);
    if (!result.ok) { skipped += 1; continue; }
    await insert(user.id, result.input);
    imported += 1;
  }
  revalidatePath("/portfolio");
  return { imported, skipped };
}

/** "Sign in with Google and save": the browser has already set the transaction aside. */
export async function signInToSave(): Promise<void> {
  await signIn(devLoginEnabled ? "dev" : "google", { redirectTo: "/portfolio" });
}

export async function deleteTransaction(formData: FormData): Promise<void> {
  const user = await getUser();
  if (!user) return;
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  // The user_id predicate is what stops one user deleting another's rows.
  const gone = await query(
    `delete from app.transactions where transaction_id = $1 and user_id = $2 returning 1`, [id.data, user.id],
  );
  if (gone.length > 0) await recordEvent(user.id, "transaction_deleted", { path: "/portfolio" });
  revalidatePath("/portfolio");
}
