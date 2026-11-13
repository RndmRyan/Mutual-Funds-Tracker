import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export type SessionUser = { id: string; name: string | null; email: string | null };

/** Call at the top of every page, action and query that touches user data. */
export async function requireUser(): Promise<SessionUser> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) redirect("/");
  return { id, name: session.user?.name ?? null, email: session.user?.email ?? null };
}
