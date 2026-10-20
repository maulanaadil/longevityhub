import {
  RegistrationStatus,
  type RegistrationQueueItem,
} from "@repo/contracts";
import Link from "next/link";

import { Badge, PageTitle } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { staffApi } from "@/lib/gateway";
import { STATUS_FILTERS, STATUS_LABEL, STATUS_TONE } from "@/lib/labels";
import { requireRole, VERIFIER_ROLES } from "@/lib/me";

const ALL = "SEMUA";

type Search = Promise<{ status?: string; cursor?: string }>;

export default async function VerificationQueue({
  searchParams,
}: {
  searchParams: Search;
}) {
  await requireRole(...VERIFIER_ROLES);
  const params = await searchParams;
  const status = RegistrationStatus.optional()
    .catch(undefined)
    .parse(params.status);
  const tab = status ?? ALL;
  const query = new URLSearchParams({
    ...(status ? { status } : {}),
    limit: "30",
    ...(params.cursor ? { cursor: params.cursor } : {}),
  });
  const page = await staffApi<{
    items: RegistrationQueueItem[];
    nextCursor: string | null;
  }>(`/v1/registrations?${query}`);

  return (
    <>
      <PageTitle subtitle="Cocokkan identitas dan kontak Calon Member, lalu verifikasi untuk menerbitkan Member ID.">
        Verifikasi member
      </PageTitle>

      <div role="tablist" className="mb-6 inline-flex rounded-full bg-fill p-1">
        {[{ value: ALL, label: "Semua" }, ...STATUS_FILTERS].map((f) => (
          <Link
            key={f.value}
            role="tab"
            aria-selected={f.value === tab}
            href={
              f.value === ALL
                ? "/verifications"
                : `/verifications?status=${f.value}`
            }
            className={`rounded-full px-5 py-2 text-[15px] transition-colors ${
              f.value === tab
                ? "bg-white font-semibold text-ink shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {page.items.length === 0 ? (
        <p className="rounded-[20px] border border-line px-6 py-12 text-center text-[17px] text-muted">
          {status
            ? `Tidak ada data ${STATUS_LABEL[status].toLowerCase()}.`
            : "Belum ada pendaftar."}
        </p>
      ) : (
        <div className="overflow-hidden rounded-[20px] border border-line">
          <table className="w-full text-left text-[15px]">
            <thead className="bg-fill text-[13px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-6 py-3 font-semibold">Nama</th>
                <th className="px-6 py-3 font-semibold">Hub</th>
                <th className="px-6 py-3 font-semibold">Tanggal daftar</th>
                <th className="px-6 py-3 font-semibold">Member ID</th>
                <th className="px-6 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((item) => (
                <tr
                  key={item.profileId}
                  className="border-t border-line transition-colors hover:bg-fill/60"
                >
                  <td className="px-6 py-4">
                    <Link
                      href={`/verifications/${item.profileId}`}
                      className="font-semibold text-ink hover:text-brand"
                    >
                      {item.fullName}
                    </Link>
                  </td>
                  <td className="px-6 py-4 text-muted">
                    {item.hubName ?? "–"}
                  </td>
                  <td className="px-6 py-4 text-muted">
                    {formatDate(item.createdAt)}
                  </td>
                  <td className="px-6 py-4 tabular-nums">
                    {item.memberNumber ?? "–"}
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex flex-wrap gap-2">
                      <Badge tone={STATUS_TONE[item.status]}>
                        {STATUS_LABEL[item.status]}
                      </Badge>
                      {item.status === "MENUNGGU_VERIFIKASI" &&
                        !item.documentsComplete && (
                          <Badge tone="warning">KTP/video belum lengkap</Badge>
                        )}
                      {item.status === "MENUNGGU_VERIFIKASI" &&
                        item.reappliedAt && (
                          <Badge tone="primary">Pengajuan ulang</Badge>
                        )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {page.nextCursor && (
        <div className="mt-6 text-center">
          <Link
            href={`/verifications?${new URLSearchParams({ ...(status ? { status } : {}), cursor: page.nextCursor })}`}
            className="text-[15px] font-semibold text-brand hover:underline"
          >
            Halaman berikutnya
          </Link>
        </div>
      )}
    </>
  );
}
