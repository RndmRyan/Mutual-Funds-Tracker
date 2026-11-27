import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/auth";
import { Tracker } from "@/components/tracker";
import { HealthStrip } from "@/components/ui";
import { getHealth } from "@/lib/queries";
import { isAdmin, requireUser } from "@/lib/session";

const NAV = [
  { href: "/portfolio", label: "My portfolio" },
  { href: "/funds", label: "Funds" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/compare", label: "Compare" },
  { href: "/methodology", label: "How it works" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const health = await getHealth();
  return (
    <>
      <Suspense fallback={null}><Tracker /></Suspense>
      <header className="border-b border-grid bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/portfolio" className="font-semibold">FundLens</Link>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="hover:text-ink">{n.label}</Link>
            ))}
            {isAdmin(user) && <Link href="/admin" className="hover:text-ink">Admin</Link>}
          </nav>
          <form
            className="ml-auto flex items-center gap-3 text-sm text-ink-2"
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          >
            <span className="hidden sm:inline">{user.name ?? user.email}</span>
            <button className="btn btn-quiet">Sign out</button>
          </form>
        </div>
      </header>
      <HealthStrip health={health} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      <footer className="border-t border-grid px-4 py-4 text-center text-xs text-muted">
        Educational project. Not financial advice. Prices are as disclosed by the fund manager; returns are
        price returns and may exclude dividends. Anonymous usage statistics are collected to improve the app
        (<Link href="/methodology" className="underline">what is recorded</Link>).
      </footer>
    </>
  );
}
