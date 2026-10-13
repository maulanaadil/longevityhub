import type { PackageView } from "@repo/contracts";
import Link from "next/link";

import { Badge, PageTitle } from "@/components/ui";
import { formatRupiah } from "@/lib/format";
import { staffApi } from "@/lib/gateway";
import { PACKAGE_ADMIN_ROLES, requireRole } from "@/lib/me";

const priceCell = (pkg: PackageView, period: "BULANAN" | "TAHUNAN") => {
  const p = pkg.prices.find((x) => x.period === period);
  if (!p) return <span className="text-muted">–</span>;
  return (
    <span className="tabular-nums">
      {formatRupiah(p.finalPrice)}
      {p.discountPercent > 0 && (
        <span className="ml-2 text-[13px] text-muted line-through">
          {formatRupiah(p.price)}
        </span>
      )}
    </span>
  );
};

export default async function PackagesPage() {
  await requireRole(...PACKAGE_ADMIN_ROLES);
  const { items } = await staffApi<{ items: PackageView[] }>(
    "/v1/packages?includeInactive=true",
  );

  return (
    <>
      <div className="flex items-start justify-between gap-6">
        <PageTitle subtitle="Katalog paket untuk semua Hub. Harga tampil di aplikasi member.">
          Paket & harga
        </PageTitle>
        <Link
          href="/packages/new"
          className="inline-flex h-12 shrink-0 items-center rounded-full bg-brand px-6 text-[15px] font-semibold text-white transition-colors hover:bg-brand-dark"
        >
          Tambah paket
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="rounded-[20px] border border-line px-6 py-12 text-center text-[17px] text-muted">
          Belum ada paket. Tambahkan paket pertama.
        </p>
      ) : (
        <div className="overflow-hidden rounded-[20px] border border-line">
          <table className="w-full text-left text-[15px]">
            <thead className="bg-fill text-[13px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-6 py-3 font-semibold">Paket</th>
                <th className="px-6 py-3 font-semibold">Durasi</th>
                <th className="px-6 py-3 font-semibold">Bulanan</th>
                <th className="px-6 py-3 font-semibold">Tahunan</th>
                <th className="px-6 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((pkg) => (
                <tr
                  key={pkg.packageId}
                  className="border-t border-line transition-colors hover:bg-fill/60"
                >
                  <td className="px-6 py-4">
                    <Link
                      href={`/packages/${pkg.packageId}`}
                      className="font-semibold text-ink hover:text-brand"
                    >
                      {pkg.name}
                    </Link>
                    <p className="text-[13px] text-muted">{pkg.code}</p>
                  </td>
                  <td className="px-6 py-4 text-muted">{pkg.duration}</td>
                  <td className="px-6 py-4">{priceCell(pkg, "BULANAN")}</td>
                  <td className="px-6 py-4">{priceCell(pkg, "TAHUNAN")}</td>
                  <td className="px-6 py-4">
                    <Badge tone={pkg.active ? "success" : "neutral"}>
                      {pkg.active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
