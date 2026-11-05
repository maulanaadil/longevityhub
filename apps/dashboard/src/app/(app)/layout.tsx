import Image from "next/image";
import type { ReactNode } from "react";

import { Button } from "@repo/ui/web";
import { ROLE_LABEL } from "@/lib/labels";
import {
  getMe,
  hasRole,
  PACKAGE_ADMIN_ROLES,
  SCHEDULER_ROLES,
  VERIFIER_ROLES,
} from "@/lib/me";
import { QueryProvider } from "@/components/query-provider";
import { canUseDashboard } from "@/lib/session";

import { signOut } from "./actions";
import { NavLink } from "./nav-link";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  const allowed = canUseDashboard(me.roles);

  return (
    <QueryProvider>
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 flex h-dvh w-64 shrink-0 flex-col border-r border-line px-4 py-6 print:hidden">
        <div className="mb-8 flex items-center gap-3 px-2">
          <Image
            src="/logo.png"
            alt=""
            width={36}
            height={36}
            className="rounded-lg"
          />
          <div className="leading-tight">
            <p className="text-md font-semibold">LongevityHub</p>
            <p className="text-sm text-muted">Dashboard admin</p>
          </div>
        </div>
        {allowed && (
          <nav className="flex flex-col gap-1">
            {hasRole(me, ...VERIFIER_ROLES) && (
              <NavLink href="/verifications">Verifikasi member</NavLink>
            )}
            {hasRole(me, ...VERIFIER_ROLES) && (
              <NavLink href="/payments">Pembayaran</NavLink>
            )}
            {hasRole(me, ...SCHEDULER_ROLES) && (
              <NavLink href="/schedules">Jadwal</NavLink>
            )}
            {hasRole(me, ...SCHEDULER_ROLES) && (
              <NavLink href="/community">Sesi komunitas</NavLink>
            )}
            {hasRole(me, ...PACKAGE_ADMIN_ROLES) && (
              <NavLink href="/packages">Paket & harga</NavLink>
            )}
          </nav>
        )}
        <div className="mt-auto border-t border-line px-2 pt-4">
          <p className="truncate text-md font-medium">
            {me.email ?? me.phone}
          </p>
          <p className="mb-3 text-sm text-muted">
            {me.roles.map((r) => ROLE_LABEL[r]).join(", ")}
          </p>
          <form action={signOut}>
            <Button
              type="submit"
              variant="secondary"
              className="h-10 w-full text-base"
            >
              Keluar
            </Button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-10 py-10 print:p-0">
        {allowed ? (
          <div className="mx-auto max-w-5xl">{children}</div>
        ) : (
          <p className="text-lg text-muted">
            Akun ini tidak memiliki akses ke dashboard admin.
          </p>
        )}
      </main>
    </div>
    </QueryProvider>
  );
}
