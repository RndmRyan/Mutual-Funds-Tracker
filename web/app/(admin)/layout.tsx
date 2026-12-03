import Link from "next/link";
import { requireAdmin } from "@/lib/session";

// The admin area has its own layout on purpose: no fund data strip, no usage tracking, and a
// header that makes it obvious this is not the product.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="font-semibold">FundLens <span className="font-normal text-ink-2">Admin</span></span>
          <span className="text-sm text-ink-2">Product analytics</span>
          <span className="ml-auto flex items-center gap-4 text-sm text-ink-2">
            <span className="hidden sm:inline">{user.name ?? user.email}</span>
            <Link href="/" className="btn btn-quiet">Back to the site</Link>
          </span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      <footer className="border-t border-border px-4 py-4 text-center text-xs text-muted-foreground">
        Usage statistics only: aggregated, pseudonymous, amounts as ranges. Times are UTC.
      </footer>
    </>
  );
}
