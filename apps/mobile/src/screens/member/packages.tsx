import type { BillingPeriod, PackageView } from "@repo/contracts";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Title } from "@/components/header";
import { PressableScale } from "@/components/pressable-scale";
import { Refresh, ScreenScroll } from "@/components/screen";
import { Segmented } from "@/components/segmented";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { usePackages } from "@/hooks/use-packages";
import { formatRupiah } from "@/lib/format";
import { PER_PERIOD, PERIOD_LABEL } from "@/lib/labels";
import { brand, colors } from "@/theme/colors";

const PERIODS: { value: BillingPeriod; label: string }[] = [
  { value: "BULANAN", label: PERIOD_LABEL.BULANAN },
  { value: "TAHUNAN", label: PERIOD_LABEL.TAHUNAN },
];

export function PackageList() {
  const packages = usePackages();
  const [period, setPeriod] = useState<BillingPeriod>("BULANAN");

  return (
    <ScreenScroll
      testID="packages"
      refreshControl={<Refresh refreshing={packages.isRefetching} onRefresh={() => packages.refetch()} />}>
      <Title subtitle="Pilih paket setelah dokter menyatakan Anda layak mengikuti program.">Paket layanan</Title>
      <Segmented value={period} options={PERIODS} onChange={setPeriod} testIDPrefix="period" />
      {packages.data ? (
        packages.data.length ? (
          packages.data.map((pkg) => <PackageCard key={pkg.packageId} pkg={pkg} period={period} />)
        ) : (
          <EmptyState title="Belum ada paket" message="Paket layanan akan tampil di sini setelah diumumkan Hub." />
        )
      ) : packages.error ? (
        <ErrorState error={packages.error} onRetry={() => packages.refetch()} />
      ) : (
        <LoadingState />
      )}
    </ScreenScroll>
  );
}

export function PriceTag({ pkg, period, large }: { pkg: PackageView; period: BillingPeriod; large?: boolean }) {
  const price = pkg.prices.find((p) => p.period === period);
  if (!price)
    return (
      <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>
        Tidak tersedia {PERIOD_LABEL[period].toLowerCase()}
      </Text>
    );
  return (
    <View style={{ gap: 2 }}>
      {price.discountPercent > 0 && (
        <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>
          <Text style={{ textDecorationLine: "line-through" }}>{formatRupiah(price.price)}</Text>
          <Text style={{ color: brand.success, fontWeight: "600" }}>{`  hemat ${price.discountPercent}%`}</Text>
        </Text>
      )}
      <Text style={{ color: colors.label, fontSize: large ? 30 : 22, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
        {formatRupiah(price.finalPrice)}
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, fontWeight: "400" }}>{PER_PERIOD[period]}</Text>
      </Text>
    </View>
  );
}

function PackageCard({ pkg, period }: { pkg: PackageView; period: BillingPeriod }) {
  return (
    <PressableScale
      testID={`package-${pkg.code}`}
      accessibilityRole="button"
      accessibilityLabel={pkg.name}
      onPress={() => router.push({ pathname: "/packages/[packageId]", params: { packageId: pkg.packageId } })}
      style={{
        backgroundColor: colors.card,
        borderRadius: 20,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: colors.separator,
        padding: 20,
        gap: 14,
      }}>
      <View style={{ gap: 4 }}>
        <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>{pkg.name}</Text>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>{pkg.duration}</Text>
      </View>
      <PriceTag pkg={pkg} period={period} />
      <View style={{ gap: 6 }}>
        {pkg.benefits.slice(0, 3).map((b) => (
          <Text key={b} style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>
            {`✓  ${b}`}
          </Text>
        ))}
      </View>
      <Text style={{ color: brand.primary, fontSize: 15, fontWeight: "600" }}>Lihat detail</Text>
    </PressableScale>
  );
}
