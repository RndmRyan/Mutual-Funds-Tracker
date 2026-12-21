import { query } from "@/lib/db";
import { getPipelineStats } from "@/lib/queries";

// Public pipeline counts for the case study on rayyanzia.vercel.app. Aggregates only, no user data.
// Rendered on request and cached at the edge for an hour, so builds never need the database.
export const dynamic = "force-dynamic";

export async function GET() {
  const [stats, [funds]] = await Promise.all([
    getPipelineStats(),
    query("select count(*) as n from analytics.dim_fund where is_current"),
  ]);
  return Response.json({
    emailsLoaded: stats.emailsLoaded,
    priceRows: stats.priceRows,
    funds: Number(funds.n),
    firstStatement: stats.firstStatement,
    lastStatement: stats.lastStatement,
  }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
