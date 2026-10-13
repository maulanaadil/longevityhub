import type { InvoiceView, PaymentInstructions, ProofView } from "@repo/contracts";
import { Text, View } from "react-native";

import { Card, Row } from "@/components/card";
import { Detail } from "@/components/profile";
import { StatusPill } from "@/components/status-pill";
import { formatDateTime, formatRupiah } from "@/lib/format";
import {
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PERIOD_LABEL,
  PROOF_STATUS_LABEL,
  PROOF_STATUS_TONE,
} from "@/lib/labels";
import { colors } from "@/theme/colors";

type Invoice = Pick<InvoiceView, "status" | "overdue">;

export function InvoiceStatusPills({ invoice, testID }: { invoice: Invoice; testID?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
      <StatusPill label={INVOICE_STATUS_LABEL[invoice.status]} tone={INVOICE_STATUS_TONE[invoice.status]} testID={testID} />
      {invoice.overdue && invoice.status === "MENUNGGU_VERIFIKASI" && <StatusPill label="Lewat tenggat" tone="warning" />}
    </View>
  );
}

export function InvoiceSummary({ invoice }: { invoice: InvoiceView }) {
  return (
    <Card title="Rincian tagihan" testID="invoice-summary">
      <Row label="Nomor tagihan" value={invoice.invoiceNumber} testID="invoice-number" />
      <Row label="Paket" value={invoice.packageName} />
      <Row label="Periode" value={PERIOD_LABEL[invoice.period]} />
      <Row label="Harga" value={formatRupiah(invoice.price)} />
      <Row
        label="Diskon"
        value={invoice.discountPercent > 0 ? `−${formatRupiah(invoice.price - invoice.total)} (${invoice.discountPercent}%)` : "–"}
      />
      <View style={{ height: 1, backgroundColor: colors.separator }} />
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 16 }}>
        <Text style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>Total</Text>
        <Text
          testID="invoice-total"
          selectable
          style={{ color: colors.label, fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
          {formatRupiah(invoice.total)}
        </Text>
      </View>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Dibuat {formatDateTime(invoice.createdAt)}</Text>
    </Card>
  );
}

export function PaymentInstructionsCard({ instructions, total }: { instructions: PaymentInstructions; total: number }) {
  return (
    <Card title="Transfer ke rekening" testID="payment-instructions">
      <Row label="Bank" value={instructions.bankName} />
      <View style={{ gap: 4 }}>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>Nomor rekening</Text>
        <Text
          testID="payment-account-number"
          selectable
          style={{ color: colors.label, fontSize: 26, fontWeight: "600", fontVariant: ["tabular-nums"], letterSpacing: 0.5 }}>
          {instructions.accountNumber}
        </Text>
      </View>
      <Row label="Atas nama" value={instructions.accountHolder} />
      <Row label="Nominal transfer" value={formatRupiah(total)} />
      {instructions.note ? (
        <Text selectable style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>
          {instructions.note}
        </Text>
      ) : null}
    </Card>
  );
}

export function ProofHistory({ proofs }: { proofs: ProofView[] }) {
  if (!proofs.length) return null;
  return (
    <Card title="Riwayat bukti pembayaran" testID="proof-history">
      {proofs.map((proof, i) => (
        <View
          key={proof.proofId}
          style={{ gap: 8, paddingTop: i ? 14 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: colors.separator }}>
          <StatusPill label={PROOF_STATUS_LABEL[proof.status]} tone={PROOF_STATUS_TONE[proof.status]} />
          <Text selectable numberOfLines={1} style={{ color: colors.label, fontSize: 15 }}>
            {proof.fileName}
          </Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Diunggah {formatDateTime(proof.uploadedAt)}</Text>
          {proof.rejectionReason && <Detail label="Alasan ditolak" value={proof.rejectionReason} />}
        </View>
      ))}
    </Card>
  );
}
