import { MergeButton, RebuildButton, UndoButton } from "@/components/admin-funds";
import { getActiveFunds, getDelistedFunds, getMergedFunds } from "@/lib/admin-funds";
import { requireAdminViewer } from "@/lib/session";

export const metadata = { title: "Admin · Funds" };
export const dynamic = "force-dynamic";

const day = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "–";

export default async function AdminFundsPage() {
  const { role } = await requireAdminViewer();
  const readOnly = role !== "admin";
  const [delisted, active, merged] = await Promise.all([getDelistedFunds(), getActiveFunds(), getMergedFunds()]);
  const pending = merged.some((m) => !m.applied);

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-xl font-semibold">Funds no longer listed</h1>
        <p className="notice">
          Al Meezan renames funds from time to time, and a renamed fund splits its price history in two: the old
          name stops and the new one starts. Merge an old name into the fund it became to join the history.
        </p>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr><th>Fund</th><th>Category</th><th>First price</th><th>Last price</th><th className="num">Rows</th><th /></tr>
            </thead>
            <tbody>
              {delisted.length === 0 && <tr><td colSpan={6} className="text-muted-foreground">Every fund is currently listed.</td></tr>}
              {delisted.map((f) => (
                <tr key={f.fund_key}>
                  <td>{f.fund_name}</td>
                  <td className="text-ink-2">{f.category ?? "–"}</td>
                  <td>{day(f.first_date)}</td>
                  <td>{day(f.last_date)}</td>
                  <td className="num">{f.n_rows}</td>
                  <td className="text-right"><MergeButton old={f} targets={active} readOnly={readOnly} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Merged funds</h2>
        {merged.length === 0 ? (
          <p className="text-sm text-muted-foreground">No funds are merged.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Old fund</th><th>Shown under</th><th>Prices</th><th>Status</th><th /></tr></thead>
              <tbody>
                {merged.map((m) => (
                  <tr key={m.old_fund_key}>
                    <td>{m.old_name}</td>
                    <td>{m.new_name ?? m.new_fund_key}</td>
                    <td>{day(m.first_date)} to {day(m.last_date)}</td>
                    <td>
                      <span className="tag">
                        {m.applied ? "Applied" : m.undone ? "Undo applied at the next run" : "Applied at the next pipeline run"}
                      </span>
                    </td>
                    <td className="text-right">{!m.undone && <UndoButton oldKey={m.old_fund_key} readOnly={readOnly} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="well space-y-2 p-4">
        <p className="text-sm text-ink-2">
          {pending
            ? "Changes are waiting for the next pipeline run. Rebuild to apply them now."
            : "Merges and undos apply at the next pipeline run."}
        </p>
        <RebuildButton label="Rebuild now" configured={!!process.env.GITHUB_DISPATCH_TOKEN} readOnly={readOnly} />
      </section>
    </div>
  );
}
