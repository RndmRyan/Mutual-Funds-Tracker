"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  const current = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <nav aria-label="Main" className="nav-scroll -mx-4 flex gap-1 overflow-x-auto px-4 max-md:order-3 max-md:w-[calc(100%+2rem)] md:mx-0 md:flex-wrap md:px-0">
      {items.map((n) => (
        <Link key={n.href} href={n.href} className="tab shrink-0 no-underline" aria-current={current(n.href) ? "page" : undefined}>
          {n.label}
        </Link>
      ))}
    </nav>
  );
}
