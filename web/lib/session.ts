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

const emails = (v: string | undefined) => (v ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export type AdminRole = "admin" | "guest";

/**
 * Admins are named in ADMIN_EMAILS, read-only guests in ADMIN_GUEST_EMAILS (comma-separated).
 * In development with AUTH_DEV_LOGIN=1, dev@localhost is an admin and guest@localhost a guest.
 */
export function adminRole(user: SessionUser): AdminRole | null {
  const email = user.email?.toLowerCase();
  if (!email) return null;
  const admins = emails(process.env.ADMIN_EMAILS);
  const guests = emails(process.env.ADMIN_GUEST_EMAILS);
  if (process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_LOGIN === "1") {
    admins.push("dev@localhost");
    guests.push("guest@localhost");
  }
  if (admins.includes(email)) return "admin";
  return guests.includes(email) ? "guest" : null;
}

export function isAdmin(user: SessionUser): boolean {
  return adminRole(user) === "admin";
}

/** True for admins and guests: whoever may open the admin area. */
export function canSeeAdmin(user: SessionUser): boolean {
  return adminRole(user) !== null;
}

/** For admin writes. Everyone else gets a 404, so the area's existence is not advertised. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isAdmin(user)) notFound();
  return user;
}

/** For admin pages that only read: admins and read-only guests. */
export async function requireAdminViewer(): Promise<{ user: SessionUser; role: AdminRole }> {
  const user = await requireUser();
  const role = adminRole(user);
  if (!role) notFound();
  return { user, role };
}
