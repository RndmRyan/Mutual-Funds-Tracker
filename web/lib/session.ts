import "server-only";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";

export type SessionUser = { id: string; name: string | null; email: string | null };

/** The signed-in user, or null for a visitor. Signing in is optional. */
export async function getUser(): Promise<SessionUser | null> {
  const session = await auth();
  const id = session?.user?.id;
  return id ? { id, name: session.user?.name ?? null, email: session.user?.email ?? null } : null;
}

/** Call at the top of every action and query that touches a signed-in user's stored data. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/");
  return user;
}

/** Admins are named in ADMIN_EMAILS (comma-separated). The local dev login is one in development. */
export function isAdmin(user: SessionUser): boolean {
  const allowed = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_LOGIN === "1") allowed.push("dev@localhost");
  return user.email !== null && allowed.includes(user.email.toLowerCase());
}

/** For admin-only pages. Non-admins get a 404, so the page's existence is not advertised. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isAdmin(user)) notFound();
  return user;
}
