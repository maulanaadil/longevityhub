import Link from "next/link";

import { PageTitle } from "@/components/ui";
import { PACKAGE_ADMIN_ROLES, requireRole } from "@/lib/me";

import { PackageForm } from "../package-form";

export default async function NewPackagePage() {
  await requireRole(...PACKAGE_ADMIN_ROLES);
  return (
    <>
      <Link
        href="/packages"
        className="mb-6 inline-block text-[15px] text-muted hover:text-ink"
      >
        ← Kembali ke daftar
      </Link>
      <PageTitle>Tambah paket</PageTitle>
      <PackageForm />
    </>
  );
}
