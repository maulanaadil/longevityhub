import type { InvoiceView } from "@repo/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, AppState, Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { InvoiceStatusPills, InvoiceSummary, PaymentInstructionsCard, ProofHistory } from "@/components/invoice";
import { Detail } from "@/components/profile";
import { Refresh, ScreenScroll } from "@/components/screen";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { useRegistration } from "@/hooks/registration/use-registration";
import { openCheckout, uploadProof, useSetInvoice, type PickedProof } from "@/hooks/invoices/use-invoice";
import { formatDate, formatDateTime, formatDueDate } from "@/lib/format";
import { keys } from "@/lib/query";
import { uploadLabel, type UploadProgress } from "@/lib/upload";
import { brand, colors, type } from "@/theme/colors";
import { api } from "@/services";

const RESULT_ENTER = FadeInDown.duration(320).easing(Easing.bezier(0.23, 1, 0.32, 1));


export function MemberInvoice() {
  const registration = useRegistration();
  const invoice = registration.data?.invoice;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {registration.data === undefined ? (
        registration.error ? (
          <ErrorState error={registration.error} onRetry={() => registration.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll
          testID="member-invoice"
          hasTopBar
          refreshControl={<Refresh refreshing={registration.isRefetching} onRefresh={() => registration.refetch()} />}>
          {invoice ? (
            <InvoiceContent invoice={invoice} />
          ) : (
            <>
              <Title>Tagihan</Title>
              <EmptyState
                testID="invoice-empty"
                title="Belum ada tagihan"
                message="Pilih paket dan periode di tab Paket untuk membuat tagihan."
              />
              <Button testID="invoice-choose-package" label="Pilih paket" onPress={() => router.push("/packages")} />
            </>
          )}
        </ScreenScroll>
      )}
    </View>
  );
}

function InvoiceContent({ invoice }: { invoice: InvoiceView }) {
  return (
    <>
      <View style={{ gap: 12 }}>
        <Title subtitle={invoice.invoiceNumber}>Tagihan</Title>
        <InvoiceStatusPills invoice={invoice} testID="invoice-status" />
      </View>

      {invoice.status === "LUNAS" && (
        <Animated.View entering={RESULT_ENTER}>
          <Card testID="invoice-paid" style={{ backgroundColor: brand.successTint, borderColor: brand.successTint }}>
            <Text style={{ color: brand.success, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>Pembayaran lunas</Text>
            <Text style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>
              Dikonfirmasi {formatDate(invoice.paidAt)}. Admin Hub akan mengaktifkan membership Anda.
            </Text>
          </Card>
        </Animated.View>
      )}

      {invoice.status === "MENUNGGU_VERIFIKASI" && (
        <Card testID="invoice-verifying">
          <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>
            Bukti sedang diperiksa
          </Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
            Bukti sedang diperiksa admin Hub, maks. 1 hari kerja.
          </Text>
          <Row label="Tenggat" value={formatDueDate(invoice.verificationDueAt)} testID="invoice-verification-due" />
        </Card>
      )}

      <InvoiceSummary invoice={invoice} />

      {invoice.status === "MENUNGGU_PEMBAYARAN" && <PaymentActions invoice={invoice} />}

      <ProofHistory proofs={invoice.proofs} />
    </>
  );
}

function PaymentActions({ invoice }: { invoice: InvoiceView }) {
  const setInvoice = useSetInvoice();
  const client = useQueryClient();
  const refreshInvoice = () => client.invalidateQueries({ queryKey: keys.registration });
  const [progress, setProgress] = useState<UploadProgress>({ stage: "preparing" });
  const rejected = invoice.proofs[0]?.status === "DITOLAK" ? invoice.proofs[0] : undefined;

  const upload = useMutation({
    mutationFn: (file: PickedProof) => uploadProof(invoice.invoiceId, file, setProgress),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setInvoice(view);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const sync = useMutation({
    mutationFn: () => api.member.v1.invoices.syncPayment(invoice.invoiceId),
    onSuccess: (view) => {
      if (view.status === "LUNAS") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setInvoice(view);
    },
    onError: refreshInvoice,
  });

  const online = useMutation({
    mutationFn: () => openCheckout(invoice.invoiceId),
    onSuccess: () => sync.mutate(),
    onError: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      refreshInvoice();
    },
  });

  const cancel = useMutation({
    mutationFn: () => api.member.v1.invoices.cancel(invoice.invoiceId),
    onSuccess: (view) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setInvoice(view);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    const contentType = asset.mimeType === "image/png" ? "image/png" : "image/jpeg";
    upload.mutate({
      uri: asset.uri,
      fileName: asset.fileName ?? (contentType === "image/png" ? "bukti-transfer.png" : "bukti-transfer.jpg"),
      contentType,
      fileSize: asset.fileSize,
    });
  };

  const confirmCancel = () =>
    Alert.alert("Batalkan tagihan?", "Tagihan ini tidak dapat dipakai lagi. Anda dapat memilih paket kembali.", [
      { text: "Kembali", style: "cancel" },
      { text: "Ya, batalkan", style: "destructive", onPress: () => cancel.mutate() },
    ]);

  const busy = upload.isPending || cancel.isPending || online.isPending || sync.isPending;
  const checkout = invoice.onlinePayment;
  const syncPayment = sync.mutate;

  useEffect(() => {
    if (!checkout || online.isPending) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") syncPayment();
    });
    return () => subscription.remove();
  }, [checkout, online.isPending, syncPayment]);

  return (
    <View style={{ gap: 12 }}>
      <Card title="Bayar online" testID="online-payment">
        <Text style={type.subhead}>
          {checkout
            ? `Selesaikan pembayaran sebelum ${formatDateTime(checkout.expiresAt)}. Status lunas diperbarui otomatis.`
            : "Virtual account, QRIS, e-wallet, atau kartu. Status lunas diperbarui otomatis."}
        </Text>
        <InlineError error={online.error} />
        {sync.isError && (
          <Text testID="online-sync-failed" style={type.subhead}>
            Status pembayaran belum dapat diperiksa. Jika Anda sudah membayar, tagihan akan lunas otomatis.
          </Text>
        )}
        <Button
          testID="online-pay"
          label={checkout ? "Lanjutkan pembayaran" : "Bayar sekarang"}
          loading={online.isPending}
          disabled={busy && !online.isPending}
          onPress={() => online.mutate()}
        />
        {checkout && (
          <Button
            testID="online-check"
            label="Cek status pembayaran"
            variant="outline"
            loading={sync.isPending}
            disabled={busy && !sync.isPending}
            onPress={() => sync.mutate()}
          />
        )}
      </Card>

      <Text accessibilityRole="header" style={type.section}>
        Atau transfer manual
      </Text>
      <PaymentInstructionsCard instructions={invoice.paymentInstructions} total={invoice.total} />
      {rejected?.rejectionReason && (
        <Card testID="proof-rejected" style={{ backgroundColor: brand.dangerTint, borderColor: brand.dangerTint }}>
          <Text style={{ color: brand.danger, fontSize: 15, fontWeight: "600" }}>Bukti sebelumnya ditolak</Text>
          <Detail label="Alasan" value={rejected.rejectionReason} />
        </Card>
      )}
      <InlineError error={upload.error ?? cancel.error} />
      <Button
        testID="proof-upload"
        label={upload.isPending ? uploadLabel(progress) : rejected ? "Unggah ulang bukti transfer" : "Unggah bukti transfer"}
        variant="secondary"
        loading={upload.isPending}
        disabled={busy && !upload.isPending}
        onPress={pick}
      />
      <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>
        Transfer sesuai total tagihan, lalu unggah foto atau tangkapan layar bukti transfer (JPG/PNG, maks. 10 MB).
      </Text>
      <Button
        testID="invoice-cancel"
        label="Batalkan tagihan"
        variant="outline"
        loading={cancel.isPending}
        disabled={busy && !cancel.isPending}
        onPress={confirmCancel}
      />
    </View>
  );
}
