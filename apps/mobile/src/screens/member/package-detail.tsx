import type { BillingPeriod } from "@repo/contracts";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Card } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { Refresh, ScreenScroll } from "@/components/screen";
import { Segmented } from "@/components/segmented";
import { ErrorState, LoadingState } from "@/components/states";
import { usePackage } from "@/hooks/use-packages";
import { PERIOD_LABEL } from "@/lib/labels";
import { PriceTag } from "@/screens/member/packages";
import { brand, colors } from "@/theme/colors";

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
          <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>
            Pemilihan paket dan pembayaran dibuka setelah hasil skrining dokter menyatakan Anda layak.
          </Text>
        </ScreenScroll>
      )}
    </View>
  );
}
