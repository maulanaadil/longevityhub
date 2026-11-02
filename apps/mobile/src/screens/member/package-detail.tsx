import type { BillingPeriod, PackageView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { Refresh, ScreenScroll } from "@/components/screen";
import { Segmented } from "@/components/segmented";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { isEligible, isOpenInvoice, useSetInvoice } from "@/hooks/invoices/use-invoice";
import { usePackage } from "@/hooks/packages/use-packages";
import { useRegistration } from "@/hooks/registration/use-registration";
import { formatRupiah } from "@/lib/format";
import { PERIOD_LABEL } from "@/lib/labels";
import { PriceTag } from "@/screens/member/packages";
import { brand, colors } from "@/theme/colors";
import { api } from "@/services";

function Bullets({ items, mark, tone }: { items: string[]; mark: string; tone: string }) {
  return (
    <View style={{ gap: 8 }}>
      {items.map((item) => (
        <View key={item} style={{ flexDirection: "row", gap: 10 }}>
          <Text style={{ color: tone, fontSize: 15, fontWeight: "700" }}>{mark}</Text>
          <Text selectable style={{ flex: 1, color: colors.label, fontSize: 15, lineHeight: 21 }}>
            {item}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function PackageDetail({ packageId }: { packageId: string }) {
  const query = usePackage(packageId);
  const pkg = query.data;
  const [period, setPeriod] = useState<BillingPeriod | null>(null);
  const periods = pkg?.prices.map((p) => ({ value: p.period, label: PERIOD_LABEL[p.period] })) ?? [];
  const selected = period ?? periods[0]?.value ?? "BULANAN";

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {!pkg ? (
        query.error ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll
          testID="package-detail"
          hasTopBar
          refreshControl={<Refresh refreshing={query.isRefetching} onRefresh={() => query.refetch()} />}>
          <Title subtitle={pkg.duration}>{pkg.name}</Title>
          {pkg.description ? (
            <Text selectable style={{ color: colors.secondaryLabel, fontSize: 17, lineHeight: 24 }}>
              {pkg.description}
            </Text>
          ) : null}

          <Card>
            {periods.length > 1 && (
              <Segmented value={selected} options={periods} onChange={setPeriod} testIDPrefix="detail-period" />
            )}
            <PriceTag pkg={pkg} period={selected} large />
          </Card>

          <Card title="Manfaat">
            <Bullets items={pkg.benefits} mark="✓" tone={brand.success} />
          </Card>
          {pkg.schedule ? (
            <Card title="Jadwal">
              <Text selectable style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>
                {pkg.schedule}
              </Text>
            </Card>
          ) : null}
          {pkg.included.length > 0 && (
            <Card title="Termasuk">
              <Bullets items={pkg.included} mark="✓" tone={brand.success} />
            </Card>
          )}
          {pkg.excluded.length > 0 && (
            <Card title="Tidak termasuk">
              <Bullets items={pkg.excluded} mark="–" tone={colors.secondaryLabel} />
            </Card>
          )}
          <ChoosePackage pkg={pkg} period={selected} />
        </ScreenScroll>
      )}
    </View>
  );
}

function Hint({ children }: { children: string }) {
  return <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>{children}</Text>;
}

function ChoosePackage({ pkg, period }: { pkg: PackageView; period: BillingPeriod }) {
  const profile = useRegistration().data;
  const setInvoice = useSetInvoice();
  const price = pkg.prices.find((p) => p.period === period);

  const create = useMutation({
    mutationFn: () => api.member.v1.invoices.create({ packageId: pkg.packageId, period }),
    onSuccess: (invoice) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setInvoice(invoice);
      router.push("/invoice");
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  if (!profile || !isEligible(profile)) {
    return <Hint>Pemilihan paket dan pembayaran dibuka setelah hasil skrining dokter menyatakan Anda layak.</Hint>;
  }
  if (!profile.agreementsComplete) return <Hint>Setujui ketentuan terlebih dahulu di Beranda.</Hint>;
  if (profile.invoice?.status === "LUNAS") return <Hint>Pembayaran paket Anda sudah lunas.</Hint>;
  if (profile.invoice && isOpenInvoice(profile.invoice)) {
    return (
      <View style={{ gap: 12 }}>
        <Hint>{`Anda masih memiliki tagihan ${profile.invoice.packageName} yang belum selesai.`}</Hint>
        <Button testID="package-open-invoice" label="Lihat tagihan" variant="outline" onPress={() => router.push("/invoice")} />
      </View>
    );
  }
  if (!profile.passportDataComplete) return <Hint>Lengkapi data diri & kontak darurat di Beranda terlebih dahulu.</Hint>;
  if (!price) return null;

  const confirm = () =>
    Alert.alert(
      "Pilih paket ini?",
      `${pkg.name} · ${PERIOD_LABEL[period]}\nTotal ${formatRupiah(price.finalPrice)}\n\nTagihan akan dibuat, lalu Anda dapat transfer dan mengunggah bukti pembayaran.`,
      [
        { text: "Batal", style: "cancel" },
        { text: "Ya, buat tagihan", onPress: () => create.mutate() },
      ],
    );

  return (
    <View style={{ gap: 12 }}>
      <InlineError error={create.error} />
      <Button testID="package-choose" label="Pilih paket ini" loading={create.isPending} onPress={confirm} />
    </View>
  );
}
