import { z } from "zod";
import { auth } from "@/auth";
import { CLIENT_EVENT_TYPES } from "@/lib/analytics";
import { recordEvents } from "@/lib/events";

// Everything the browser sends is validated against a closed list: unknown event types and
// unknown properties are rejected, so free text can never reach the analytics pipeline.
const Props = z
  .object({
    path: z.string().max(100).regex(/^\/[a-zA-Z0-9/_\-[\]]*$/),
    fund_key: z.string().min(1).max(200),
    category: z.string().min(1).max(100),
    range: z.enum(["1m", "3m", "6m", "1y", "ytd", "all"]),
    forecast_on: z.boolean(),
    fund_count: z.number().int().min(0).max(20),
    error_code: z.string().max(60),
    load_ms: z.number().int().min(0).max(600_000),
    device: z.enum(["mobile", "desktop"]),
  })
  .partial()
  .strict();

const Body = z.object({
  events: z.array(z.object({ type: z.enum(CLIENT_EVENT_TYPES), props: Props.optional() })).min(1).max(20),
});

export async function POST(request: Request): Promise<Response> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return new Response(null, { status: 401 });

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return new Response(null, { status: 400 });

  await recordEvents(userId, parsed.data.events);
  return new Response(null, { status: 204 });
}
