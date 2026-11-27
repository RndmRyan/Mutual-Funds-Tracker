import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import type { EventProps, EventType } from "@/lib/analytics";
import { query } from "@/lib/db";

/**
 * A stable pseudonym for analytics. It is a keyed hash, so the same person is always the same
 * `u_…` id (needed to count users and sessions) but the id cannot be turned back into a user
 * row without the server secret. The format is enforced again by the pipeline's data contract.
 */
export function analyticsId(userId: string): string {
  const key = process.env.ANALYTICS_SALT ?? process.env.AUTH_SECRET;
  if (!key) throw new Error("ANALYTICS_SALT or AUTH_SECRET must be set");
  return `u_${createHmac("sha256", key).update(userId).digest("hex").slice(0, 16)}`;
}

export type TrackedEvent = { type: EventType; props?: EventProps };

/**
 * Write events to the outbox in the StreamLens envelope format. The event time is the server
 * clock: a browser clock is not trusted to order events.
 *
 * Analytics must never break the product, so a failure here is logged and swallowed.
 */
export async function recordEvents(userId: string, events: TrackedEvent[]): Promise<void> {
  if (events.length === 0 || process.env.ANALYTICS_DISABLED === "1") return;
  try {
    // Same promise as the browser tracker: with Do Not Track on, nothing is recorded.
    if ((await headers()).get("dnt") === "1") return;
    const entityId = analyticsId(userId);
    const now = new Date().toISOString();
    const rows = events.map((e) =>
      JSON.stringify({
        event_id: randomUUID(),
        source: "web",
        event_type: e.type,
        entity_id: entityId,
        event_time: now,
        schema_version: 1,
        payload: e.props ?? {},
      }),
    );
    await query(`insert into app.event_outbox (event) select unnest($1::text[])::jsonb`, [rows]);
  } catch (error) {
    console.error("analytics: could not record events", error);
  }
}

export const recordEvent = (userId: string, type: EventType, props?: EventProps) =>
  recordEvents(userId, [{ type, props }]);
