"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export type AdminResult = { ok: boolean; message: string };

const Key = z.string().trim().min(1).max(200);

/** Show an old (no longer listed) fund's prices under an active fund. Takes effect at the next build. */
export async function mergeFund(oldKey: string, newKey: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = z.object({ o: Key, n: Key }).safeParse({ o: oldKey, n: newKey });
  if (!parsed.success || parsed.data.o === parsed.data.n) return { ok: false, message: "Choose a different fund." };
  const { o, n } = parsed.data;
  const [check] = await query<{ old_ok: boolean; new_ok: boolean; chained: boolean }>(
    `select exists (select 1 from analytics.mart_fund_performance where fund_key = $1 and not is_active) as old_ok,
            exists (select 1 from analytics.mart_fund_performance where fund_key = $2 and is_active) as new_ok,
            exists (select 1 from app.fund_merges where new_fund_key = $1 and undone_at is null) as chained`,
    [o, n],
  );
  if (!check.old_ok) return { ok: false, message: "That fund is not in the no longer listed set." };
  if (!check.new_ok) return { ok: false, message: "Choose a fund that is currently listed." };
  if (check.chained) return { ok: false, message: "Other funds are merged into this one. Undo those first." };
  await query(
    `insert into app.fund_merges (old_fund_key, new_fund_key, merged_by)
     values ($1, $2, $3)
     on conflict (old_fund_key)
     do update set new_fund_key = excluded.new_fund_key, merged_at = now(), merged_by = excluded.merged_by, undone_at = null`,
    [o, n, admin.email],
  );
  revalidatePath("/admin/funds");
  return { ok: true, message: "Merge saved. It is applied at the next pipeline run." };
}

export async function undoMerge(oldKey: string): Promise<AdminResult> {
  await requireAdmin();
  const key = Key.safeParse(oldKey);
  if (!key.success) return { ok: false, message: "Unknown fund." };
  await query(`update app.fund_merges set undone_at = now() where old_fund_key = $1 and undone_at is null`, [key.data]);
  revalidatePath("/admin/funds");
  return { ok: true, message: "Merge undone. It is applied at the next pipeline run." };
}

/** Start the daily pipeline workflow on GitHub Actions: fetch emails, dbt build, forecast, alerts. */
export async function rebuildNow(): Promise<AdminResult> {
  await requireAdmin();
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return { ok: false, message: "GITHUB_DISPATCH_TOKEN is not set." };
  const repo = process.env.GITHUB_REPO || "RndmRyan/Mutual-Funds-Tracker";
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/daily_pipeline.yml/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "investoptics-admin",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  if (res.status !== 204) return { ok: false, message: `GitHub refused the request (${res.status}).` };
  return { ok: true, message: "Pipeline started. It takes a few minutes." };
}
