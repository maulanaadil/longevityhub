import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge, Card, Field, PageTitle } from "@repo/ui/web";
import { ApiError } from "@/config/http";
import { formatDateTime, formatDayTime, formatRupiah } from "@/lib/format";
import {
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PAYMENT_METHOD_LABEL,
  PERIOD_LABEL,
  PROOF_STATUS_LABEL,
  PROOF_STATUS_TONE,
} from "@/lib/labels";
import { requireRole, VERIFIER_ROLES } from "@/lib/me";
import { api } from "@/services";

import { PaymentDecision } from "./payment-decision";

export default async function PaymentDetail({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  await requireRole(...VERIFIER_ROLES);
  const { invoiceId } = await params;
  const invoice = await api.member.v1.invoices
    .get(invoiceId)
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    });
  const latest = invoice.proofs[0];
  const isImage = latest?.contentType.startsWith("image/");

  return (
    <>
      <Link
        href={`/payments?status=${invoice.status}`}
        className="mb-6 inline-block text-md text-muted hover:text-ink"
      >
        ← Kembali ke daftar
      </Link>
      <PageTitle subtitle={invoice.invoiceNumber}>{invoice.fullName}</PageTitle>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-6">
          <Card title="Tagihan">
            <dl>
              <Field
                label="Status"
                value={
                  <span className="inline-flex gap-2">
                    <Badge tone={INVOICE_STATUS_TONE[invoice.status]}>
                      {INVOICE_STATUS_LABEL[invoice.status]}
                    </Badge>
                    {invoice.overdue && (
                      <Badge tone="warning">Lewat tenggat</Badge>
                    )}
                  </span>
                }
              />
              <Field label="Member ID" value={invoice.memberNumber} />
              <Field label="Hub" value={invoice.hubName} />
              <Field
                label="Paket"
                value={`${invoice.packageName} (${invoice.packageCode})`}
              />
              <Field label="Periode" value={PERIOD_LABEL[invoice.period]} />
              <Field label="Harga" value={formatRupiah(invoice.price)} />
              <Field label="Diskon" value={`${invoice.discountPercent}%`} />
              <Field
                label="Total"
                value={
                  <strong className="tabular-nums">
                    {formatRupiah(invoice.total)}
                  </strong>
                }
              />
              <Field
                label="Dibuat"
                value={formatDateTime(invoice.createdAt, invoice.hubTimezone)}
              />
              {invoice.status === "MENUNGGU_VERIFIKASI" && (
                <Field
                  label="Tenggat verifikasi"
                  value={formatDayTime(
                    invoice.verificationDueAt,
                    invoice.hubTimezone,
                  )}
                />
              )}
              {invoice.paidAt && (
                <Field
                  label="Lunas"
                  value={formatDateTime(invoice.paidAt, invoice.hubTimezone)}
                />
              )}
              {invoice.paymentMethod && (
                <Field
                  label="Metode pembayaran"
                  value={PAYMENT_METHOD_LABEL[invoice.paymentMethod]}
                />
              )}
              {invoice.paymentMethod !== "MIDTRANS" && (
                <Field
                  label="Rekening tujuan"
                  value={`${invoice.paymentInstructions.bankName} ${invoice.paymentInstructions.accountNumber} a.n. ${invoice.paymentInstructions.accountHolder}`}
                />
              )}
            </dl>
          </Card>

          <Card title="Bukti pembayaran">
            {!latest ? (
              <p className="text-md text-muted">
                {invoice.paymentMethod === "MIDTRANS"
                  ? "Dibayar online melalui Midtrans, tanpa bukti transfer."
                  : "Member belum mengunggah bukti transfer."}
              </p>
            ) : (
              <div className="flex flex-col gap-5">
                {invoice.proofDownloadUrl &&
                  (isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not a static asset
                    <img
                      src={invoice.proofDownloadUrl}
                      alt={`Bukti transfer ${invoice.invoiceNumber}`}
                      className="max-h-drawer w-auto self-start rounded-2xl border border-line"
                    />
                  ) : (
                    <a
                      href={invoice.proofDownloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-brand hover:underline"
                    >
                      Buka {latest.fileName}
                    </a>
                  ))}
                <ul className="flex flex-col gap-3">
                  {invoice.proofs.map((p) => (
                    <li
                      key={p.proofId}
                      className="rounded-2xl bg-fill px-5 py-4 text-md"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <Badge tone={PROOF_STATUS_TONE[p.status]}>
                          {PROOF_STATUS_LABEL[p.status]}
                        </Badge>
                        <span className="text-muted">{p.fileName}</span>
                        <span className="text-sm text-muted">
                          {formatDateTime(p.uploadedAt, invoice.hubTimezone)}
                        </span>
                      </div>
                      {p.rejectionReason && (
                        <p className="mt-2">Alasan: {p.rejectionReason}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </div>

        {invoice.status === "MENUNGGU_VERIFIKASI" && (
          <PaymentDecision
            invoiceId={invoice.invoiceId}
            total={formatRupiah(invoice.total)}
          />
        )}
      </div>
    </>
  );
}
