"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({
  href,
  children,
}: {
  href: string;
  children: string;
}) {
  const active = usePathname().startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-xl px-4 py-2.5 text-[15px] transition-colors ${
        active
          ? "bg-brand-tint font-semibold text-brand"
          : "text-ink hover:bg-fill"
      }`}
    >
      {children}
    </Link>
  );
}
