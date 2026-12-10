import { RebuildButton } from "@/components/admin-funds";
import { getPipeline } from "@/lib/admin-funds";
import { requireAdminViewer } from "@/lib/session";

export const metadata = { title: "Admin · Pipeline" };
export const dynamic = "force-dynamic";

const pkt = (iso: string | null) =>
  iso
    ? new Date(iso.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")).toLocaleString("en-GB", {
        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi",
      })
    : "–";

export default async function AdminPipelinePage() {
  const { role } = await requireAdminViewer();
  const p = await getPipeline();
  const max = Math.max(1, ...p.hours);

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-xl font-semibold">Pipeline</h1>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div className="card p-4">
            <dt className="text-sm text-ink-2">Last email received</dt>
            <dd className="mt-1 font-semibold">{pkt(p.last_received)}</dd>
          </div>
          <div className="card p-4">
            <dt className="text-sm text-ink-2">Last loaded</dt>
            <dd className="mt-1 font-semibold">{pkt(p.last_loaded)}</dd>
          </div>
          <div className="card p-4">
            <dt className="text-sm text-ink-2">Last pipeline run</dt>
            <dd className="mt-1 font-semibold">
              {p.run ? `${p.run.status}, ${pkt(p.run.finished_at ?? p.run.started_at)}` : "No runs recorded"}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-muted-foreground">All times are Pakistan time.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">When the email arrives</h2>
        {p.total === 0 ? (
          <p className="text-sm text-muted-foreground">No emails in the last 90 days.</p>
        ) : (
          <>
            <p className="text-sm text-ink-2">
              {p.total} emails in the last 90 days. Half had arrived by {p.p50} and nine in ten by {p.p90}, counting
              each day from noon.
            </p>
            <ul className="space-y-1">
              {p.hours.map((n, h) => (
                <li key={h} className="flex items-center gap-3 text-sm">
                  <span className="w-12 shrink-0 tabular-nums text-ink-2">{String(h).padStart(2, "0")}:00</span>
                  <div className="h-1.5 flex-1 rounded-full" style={{ background: "var(--grid)" }}>
                    <div className="h-1.5 rounded-full" style={{ width: `${(n / max) * 100}%`, background: "var(--series-1)" }} />
                  </div>
                  <span className="w-8 shrink-0 text-right tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="well space-y-2 p-4">
        <p className="text-sm text-ink-2">Runs the whole pipeline: fetch the emails, build the tables, then forecasts and alerts.</p>
        <RebuildButton label="Fetch and rebuild now" configured={!!process.env.GITHUB_DISPATCH_TOKEN} readOnly={role !== "admin"} />
      </section>
    </div>
  );
}
