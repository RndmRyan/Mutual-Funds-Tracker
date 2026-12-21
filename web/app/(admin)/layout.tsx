import Link from "next/link";
import { Wordmark } from "@/components/logo";
import { requireAdminViewer } from "@/lib/session";

// The admin area has its own layout on purpose: no fund data strip, no usage tracking, and a
// header that makes it obvious this is not the product.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, role } = await requireAdminViewer();
  return (
    <>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="flex items-center gap-2"><Wordmark /><span className="text-ink-2">Admin</span></span>
          <nav className="flex flex-wrap items-center gap-4 text-sm text-ink-2">
            <Link href="/admin" className="hover:text-foreground">Analytics</Link>
            <Link href="/admin/funds" className="hover:text-foreground">Funds</Link>
            <Link href="/admin/pipeline" className="hover:text-foreground">Pipeline</Link>
            <a href="/admin/suggestions.txt" className="hover:text-foreground">Suggestions (.txt)</a>
          </nav>
          <span className="ml-auto flex items-center gap-4 text-sm text-ink-2">
            {role === "guest" && <span className="tag">View only</span>}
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
