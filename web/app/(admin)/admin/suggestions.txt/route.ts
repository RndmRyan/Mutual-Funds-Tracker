import { query } from "@/lib/db";
import { canSeeAdmin, getUser } from "@/lib/session";

// The suggestion box as a plain list: "1. Chris from xyz wants feature: make it dark themed".
export async function GET(): Promise<Response> {
  const user = await getUser();
  if (!user || !canSeeAdmin(user)) return new Response("Not found", { status: 404 });
  const rows = await query(`select name, from_where, message from app.suggestions order by created_at`);
  const text = rows
    .map((r, i) => `${i + 1}. ${r.name}${r.from_where ? ` from ${r.from_where}` : ""} wants feature: ${r.message.replace(/\s+/g, " ")}`)
    .join("\n");
  return new Response(text ? `${text}\n` : "No suggestions yet.\n", {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
