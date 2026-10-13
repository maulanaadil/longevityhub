import { InvoiceStatus, type InvoiceQueueItem } from "@repo/contracts";
import Link from "next/link";

import { Badge, PageTitle } from "@/components/ui";
import { formatDate, formatDueDate, formatRupiah } from "@/lib/format";
import { staffApi } from "@/lib/gateway";
import {
  INVOICE_FILTERS,
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PERIOD_LABEL,
} from "@/lib/labels";
import { requireRole, VERIFIER_ROLES } from "@/lib/me";

type Search = Promise<{ status?: string; cursor?: string }>;

export default async function PaymentsQueue({
  searchParams,
}: {
  searchParams: Search;
}) {
  await requireRole(...VERIFIER_ROLES);
  const params = await searchParams;
  const status = InvoiceStatus.catch("MENUNGGU_VERIFIKASI").parse(
    params.status,
  );
  const query = new URLSearchParams({
    status,
    limit: "30",
    ...(params.cursor ? { cursor: params.cursor } : {}),
  });
  const page = await staffApi<{
    items: InvoiceQueueItem[];
    nextCursor: string | null;
  }>(`/v1/invoices?${query}`);

  return (
    <>
      <PageTitle subtitle="Cocokkan paket, periode, diskon, total, dan bukti transfer. Jangan menandai lunas tanpa bukti.">
        Pembayaran
      </PageTitle>

      <div role="tablist" className="mb-6 inline-flex rounded-full bg-fill p-1">
        {INVOICE_FILTERS.map((f) => (
          <Link
            key={f.value}
            role="tab"
            aria-selected={f.value === status}
            href={`/payments?status=${f.value}`}
            className={`rounded-full px-5 py-2 text-[15px] transition-colors ${
              f.value === status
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
          Tidak ada tagihan {INVOICE_STATUS_LABEL[status].toLowerCase()}.
        </p>
      ) : (
        <div className="overflow-hidden rounded-[20px] border border-line">
          <table className="w-full text-left text-[15px]">
            <thead className="bg-fill text-[13px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-6 py-3 font-semibold">Member</th>
                <th className="px-6 py-3 font-semibold">Paket</th>
                <th className="px-6 py-3 font-semibold">Total</th>
                <th className="px-6 py-3 font-semibold">
                  {status === "MENUNGGU_VERIFIKASI" ? "Tenggat" : "Dibuat"}
                </th>
                <th className="px-6 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((item) => (
                <tr
                  key={item.invoiceId}
                  className="border-t border-line transition-colors hover:bg-fill/60"
                >
                  <td className="px-6 py-4">
                    <Link
                      href={`/payments/${item.invoiceId}`}
                      className="font-semibold text-ink hover:text-brand"
                    >
                      {item.fullName}
                    </Link>
                    <p className="text-[13px] text-muted">
                      {item.invoiceNumber}
                    </p>
                  </td>
                  <td className="px-6 py-4 text-muted">
                    {item.packageName} · {PERIOD_LABEL[item.period]}
                  </td>
                  <td className="px-6 py-4 tabular-nums">
                    {formatRupiah(item.total)}
                  </td>
                  <td className="px-6 py-4 text-muted">
                    {status === "MENUNGGU_VERIFIKASI"
                      ? formatDueDate(item.verificationDueAt)
                      : formatDate(item.createdAt)}
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex gap-2">
                      <Badge tone={INVOICE_STATUS_TONE[item.status]}>
                        {INVOICE_STATUS_LABEL[item.status]}
                      </Badge>
                      {item.overdue && (
                        <Badge tone="warning">Lewat tenggat</Badge>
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
            href={`/payments?status=${status}&cursor=${page.nextCursor}`}
            className="text-[15px] font-semibold text-brand hover:underline"
          >
            Halaman berikutnya
          </Link>
        </div>
      )}
    </>
  );
}
