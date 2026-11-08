import type { StaffInvoiceView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Alert, Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { InvoiceStatusPills, InvoiceSummary, ProofHistory } from "@/components/invoice";
import { PressableScale } from "@/components/pressable-scale";
import { Refresh, ScreenScroll } from "@/components/screen";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { useInvoiceDetail, usePaymentCache } from "@/hooks/invoices/use-payments";
import { reachableUploadUrl } from "@/lib/upload";
import { api } from "@/services";
import { formatDateTime, formatDueDate, formatRupiah } from "@/lib/format";
import { useRole } from "@/lib/session";
import { overdueColor } from "@/screens/staff/queue-list";
import { brand, colors } from "@/theme/colors";

const RESULT_ENTER = FadeInDown.duration(320).easing(Easing.bezier(0.23, 1, 0.32, 1));

const IMAGE_TYPES = ["image/jpeg", "image/png"];

export function PaymentDetail({ invoiceId }: { invoiceId: string }) {
  const detail = useInvoiceDetail(invoiceId);
  const cache = usePaymentCache();
  const { isHubAdmin } = useRole();

  const verify = useMutation({
    mutationFn: () => api.member.v1.invoices.verify(invoiceId),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const invoice = detail.data;

  const confirmVerify = (view: StaffInvoiceView) =>
    Alert.alert(
      "Verifikasi lunas?",
      `Pastikan nominal dan rekening sesuai: ${formatRupiah(view.total)} ke ${view.paymentInstructions.bankName} ${view.paymentInstructions.accountNumber}.`,
      [
        { text: "Batal", style: "cancel" },
        { text: "Ya, lunas", onPress: () => verify.mutate() },
      ],
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {!invoice ? (
        detail.error ? (
          <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll
          testID="invoice-detail"
          hasTopBar
          refreshControl={<Refresh refreshing={detail.isRefetching} onRefresh={() => detail.refetch()} />}>
          <View style={{ gap: 12 }}>
            <Title subtitle={invoice.invoiceNumber}>{invoice.fullName}</Title>
            <InvoiceStatusPills invoice={invoice} testID="invoice-status" />
          </View>

          {invoice.status === "LUNAS" && (
            <Animated.View entering={RESULT_ENTER}>
              <Card style={{ backgroundColor: brand.successTint, borderColor: brand.successTint }}>
                <Text style={{ color: brand.success, fontSize: 15, fontWeight: "600" }}>Pembayaran lunas</Text>
                <Text style={{ color: colors.label, fontSize: 15 }}>
                  {invoice.paymentMethod === "MIDTRANS" ? "Dibayar online" : "Diverifikasi"} {formatDateTime(invoice.paidAt)}
                </Text>
              </Card>
            </Animated.View>
          )}

          <Card title="Member">
            <Row label="Nama" value={invoice.fullName} />
            <Row label="Member ID" value={invoice.memberNumber} />
            <Row label="Hub" value={invoice.hubName} />
          </Card>

          <InvoiceSummary invoice={invoice} />

          {invoice.paymentMethod !== "MIDTRANS" && (
            <Card title="Rekening tujuan">
              <Row label="Bank" value={invoice.paymentInstructions.bankName} />
              <Row label="Nomor rekening" value={invoice.paymentInstructions.accountNumber} />
              <Row label="Atas nama" value={invoice.paymentInstructions.accountHolder} />
            </Card>
          )}

          <LatestProof invoice={invoice} />

          {invoice.status === "MENUNGGU_VERIFIKASI" && isHubAdmin && (
            <View style={{ gap: 12 }}>
              <InlineError error={verify.error} />
              <Button testID="invoice-verify" label="Verifikasi lunas" loading={verify.isPending} onPress={() => confirmVerify(invoice)} />
              <Button
                testID="invoice-reject-proof"
                label="Tolak bukti"
                variant="outline"
                disabled={verify.isPending}
                onPress={() => router.push({ pathname: "/reject-proof/[invoiceId]", params: { invoiceId } })}
              />
              <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>
                Jangan menandai lunas tanpa bukti pembayaran yang sesuai.
              </Text>
            </View>
          )}

          <ProofHistory proofs={invoice.proofs} />
        </ScreenScroll>
      )}
    </View>
  );
}

function LatestProof({ invoice }: { invoice: StaffInvoiceView }) {
  const proof = invoice.proofs[0];
  if (!proof || !invoice.proofDownloadUrl) return null;
  const url = reachableUploadUrl(invoice.proofDownloadUrl);
  const open = () => WebBrowser.openBrowserAsync(url);
  const waiting = invoice.status === "MENUNGGU_VERIFIKASI";

  return (
    <Card title="Bukti pembayaran terbaru" testID="latest-proof">
      {IMAGE_TYPES.includes(proof.contentType) ? (
        <PressableScale accessibilityRole="imagebutton" accessibilityLabel="Buka bukti pembayaran" onPress={open}>
          <Image
            testID="proof-image"
            source={{ uri: url }}
            contentFit="contain"
            transition={200}
            style={{ width: "100%", height: 380, borderRadius: 16, backgroundColor: colors.fill }}
          />
        </PressableScale>
      ) : (
        <Button testID="proof-open" label="Buka PDF bukti" variant="secondary" onPress={open} />
      )}
      <Text selectable numberOfLines={1} style={{ color: colors.label, fontSize: 15 }}>
        {proof.fileName}
      </Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Diunggah {formatDateTime(proof.uploadedAt)}</Text>
      {waiting && (
        <Text style={{ color: overdueColor(invoice.overdue), fontSize: 13 }}>
          Tenggat verifikasi {formatDueDate(invoice.verificationDueAt)} · maks. 1 hari kerja
        </Text>
      )}
    </Card>
  );
}
