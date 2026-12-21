import Link from "next/link";
import { Suspense } from "react";
import { devLoginEnabled, signIn, signOut } from "@/auth";
import { NavLinks } from "@/components/nav-links";
import { Tracker } from "@/components/tracker";
import { Button } from "@/components/ui/button";
import { canSeeAdmin, getUser } from "@/lib/session";

const REPO = "https://github.com/RndmRyan/Mutual-Funds-Tracker";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const nav = [
    { href: "/", label: "Home" },
    { href: "/portfolio", label: "My portfolio" },
    { href: "/funds", label: "Funds" },
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/compare", label: "Compare" },
    { href: "/methodology", label: "How it works" },
    ...(user && canSeeAdmin(user) ? [{ href: "/admin", label: "Admin" }] : []),
  ];
  return (
    <>
      {/* Usage analytics only for people who signed in; visitors are not tracked. */}
      {user && <Suspense fallback={null}><Tracker /></Suspense>}
      <header className="site-header">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3">
          <Link href="/" className="text-lg font-bold tracking-tight no-underline">
            Fund<span className="text-brand">Lens</span>
          </Link>
          <NavLinks items={nav} />
          <div className="ml-auto flex items-center gap-2 text-sm text-ink-2">
            {user ? (
              <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}
                className="flex items-center gap-3">
                <span className="hidden sm:inline">{user.name ?? user.email}</span>
                <Button variant="outline" size="sm">Sign out</Button>
              </form>
            ) : (
              <>
                {devLoginEnabled && (
                  <form action={async () => { "use server"; await signIn("dev", { redirectTo: "/portfolio" }); }}>
                    <Button variant="ghost" size="sm">Dev login</Button>
                  </form>
                )}
                {devLoginEnabled && (
                  <form action={async () => { "use server"; await signIn("dev-guest", { redirectTo: "/admin" }); }}>
                    <Button variant="ghost" size="sm">Dev guest</Button>
                  </form>
                )}
                <form action={async () => { "use server"; await signIn("google", { redirectTo: "/portfolio" }); }}>
                  <Button variant="outline" size="sm">Sign in</Button>
                </form>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-5 text-sm text-muted-foreground">
          <span>A personal data engineering project by <a href="https://rayyanzia.vercel.app" className="underline">Rayyan Zia</a>. Not affiliated with Al Meezan. Not financial advice.</span>
          <span className="ml-auto flex gap-4">
            <Link href="/methodology" className="underline">How it works</Link>
            <a href={REPO} className="underline">Source on GitHub</a>
          </span>
        </div>
      </footer>
    </>
  );
}
