import type { InvoiceStatus } from "@repo/contracts";
import { router } from "expo-router";
import { useState } from "react";

import { Title } from "@/components/header";
import { InvoiceStatusPills } from "@/components/invoice";
import { Segmented } from "@/components/segmented";
import { useInvoiceQueue } from "@/hooks/invoices/use-payments";
import { formatDate, formatDueDate, formatRupiah } from "@/lib/format";
import { INVOICE_FILTERS, PERIOD_LABEL } from "@/lib/labels";

import { QueueList, QueueRow } from "./queue-list";

const EMPTY: Record<InvoiceStatus, { title: string; message: string }> = {
  MENUNGGU_VERIFIKASI: {
    title: "Tidak ada bukti menunggu",
    message: "Bukti transfer yang diunggah member akan muncul di sini untuk diverifikasi.",
  },
  MENUNGGU_PEMBAYARAN: {
    title: "Tidak ada tagihan terbuka",
    message: "Tagihan yang belum dibayar atau buktinya ditolak akan muncul di sini.",
  },
  LUNAS: { title: "Belum ada pembayaran lunas", message: "Tagihan yang sudah Anda verifikasi lunas akan muncul di sini." },
  DIBATALKAN: { title: "Tidak ada tagihan dibatalkan", message: "Tagihan yang dibatalkan member akan muncul di sini." },
};

export function PaymentQueue() {
  const [status, setStatus] = useState<InvoiceStatus>("MENUNGGU_VERIFIKASI");
  const queue = useInvoiceQueue(status);

  return (
    <QueueList
      testID="payment-queue"
      header={
        <>
          <Title subtitle="Cocokkan bukti transfer dengan paket, periode, diskon, dan total tagihan.">Pembayaran</Title>
          <Segmented value={status} options={INVOICE_FILTERS} onChange={setStatus} testIDPrefix="invoice-filter" />
        </>
      }
      items={queue.data}
      error={queue.error}
      isLoading={queue.isLoading}
      isRefetching={queue.isRefetching && !queue.isFetchingNextPage}
      refetch={() => queue.refetch()}
      hasNextPage={queue.hasNextPage}
      fetchNextPage={() => queue.fetchNextPage()}
      keyOf={(i) => i.invoiceId}
      empty={EMPTY[status]}
      renderItem={(item) => (
        <QueueRow
          testID={`invoice-row-${item.invoiceId}`}
          title={item.fullName}
          subtitle={`${item.packageName} · ${PERIOD_LABEL[item.period]} · ${formatRupiah(item.total)}`}
          meta={
            item.status === "MENUNGGU_VERIFIKASI"
              ? `${item.invoiceNumber} · Tenggat ${formatDueDate(item.verificationDueAt)}`
              : `${item.invoiceNumber} · Dibuat ${formatDate(item.createdAt)}`
          }
          pills={<InvoiceStatusPills invoice={item} />}
          onPress={() => router.push({ pathname: "/invoice/[invoiceId]", params: { invoiceId: item.invoiceId } })}
        />
      )}
    />
  );
}
