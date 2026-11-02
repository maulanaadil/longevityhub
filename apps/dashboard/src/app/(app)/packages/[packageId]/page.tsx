import Link from "next/link";
import { notFound } from "next/navigation";

import { PageTitle } from "@/components/ui";
import { ApiError } from "@/config/http";
import { PACKAGE_ADMIN_ROLES, requireRole } from "@/lib/me";
import { api } from "@/services";

import { PackageForm } from "../package-form";

export default async function EditPackagePage({
  params,
}: {
  params: Promise<{ packageId: string }>;
}) {
  await requireRole(...PACKAGE_ADMIN_ROLES);
  const { packageId } = await params;
  const pkg = await api.member.v1.packages
    .get(packageId)
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    });
  return (
    <>
      <Link
        href="/packages"
        className="mb-6 inline-block text-[15px] text-muted hover:text-ink"
      >
        ← Kembali ke daftar
      </Link>
      <PageTitle subtitle={pkg.code}>{pkg.name}</PageTitle>
      <PackageForm initial={pkg} />
    </>
  );
}
