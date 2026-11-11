import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { useCallback, useState, type ReactElement, type ReactNode } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { Symbol } from "@/components/list";
import { brand, colors } from "@/theme/colors";

export const ON_BRAND_MUTED = "rgba(255,255,255,0.78)";
export const ON_BRAND_PLACEHOLDER = "rgba(255,255,255,0.22)";
const OVERLAP = 44;

export function BrandMark() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 11,
          borderCurve: "continuous",
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
        }}>
        <Image
          source={require("@/assets/images/logo.png")}
          accessibilityLabel="Logo LongevityHub"
          contentFit="contain"
          style={{ width: 30, height: 30 }}
        />
      </View>
      <Text style={{ color: brand.onPrimary, fontSize: 17, fontWeight: "700", letterSpacing: -0.2 }}>LongevityHub</Text>
    </View>
  );
}

/** Purple header with a curved corner and a green corner accent, after the MyPertamina reference. */
export function BrandHeader({ right, children }: { right?: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        backgroundColor: brand.primary,
        paddingTop: insets.top + 12,
        paddingHorizontal: 20,
        paddingBottom: OVERLAP + 28,
        borderBottomLeftRadius: 44,
        borderCurve: "continuous",
        overflow: "hidden",
        gap: 24,
      }}>
      <View
        style={{
          position: "absolute",
          top: -130,
          left: -130,
          width: 200,
          height: 200,
          backgroundColor: brand.accentLight,
          opacity: 0.9,
          transform: [{ rotate: "45deg" }],
        }}
      />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 }}>
        <BrandMark />
        {right}
      </View>
      {children}
    </View>
  );
}

export function HeaderName({ eyebrow, name, caption }: { eyebrow?: string; name: string; caption?: string | null }) {
  return (
    <View style={{ gap: 4 }}>
      {eyebrow && <Text style={{ color: ON_BRAND_MUTED, fontSize: 15 }}>{eyebrow}</Text>}
      <Text
        testID="header-name"
        accessibilityRole="header"
        numberOfLines={2}
        style={{ color: brand.onPrimary, fontSize: 26, fontWeight: "700", letterSpacing: -0.5, lineHeight: 31 }}>
        {name}
      </Text>
      {caption ? (
        <Text selectable style={{ color: ON_BRAND_MUTED, fontSize: 15, fontVariant: ["tabular-nums"] }}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/** Scroll view for screens under a BrandHeader; `floating` overlaps the header's bottom edge. */
export function BrandScreen({
  header,
  floating,
  children,
  testID,
  refreshing,
  onRefresh,
}: {
  header: ReactElement;
  floating: ReactElement;
  children: ReactNode;
  testID?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);
  const [pastHeader, setPastHeader] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(pastHeader ? "dark" : "light");
      return () => setStatusBarStyle("dark");
    }, [pastHeader]),
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 180, backgroundColor: brand.primary }} />
      <ScrollView
        testID={testID}
        contentInsetAdjustmentBehavior="never"
        scrollEventThrottle={32}
        onScroll={(e) => {
          const past = headerHeight > 0 && e.nativeEvent.contentOffset.y > headerHeight - insets.top;
          if (past !== pastHeader) setPastHeader(past);
        }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={!!refreshing}
              onRefresh={onRefresh}
              tintColor={brand.onPrimary}
              colors={[brand.primary]}
              progressViewOffset={insets.top}
            />
          ) : undefined
        }>
        <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>{header}</View>
        <View
          style={{
            flexGrow: 1,
            backgroundColor: colors.background,
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 96,
            gap: 24,
          }}>
          <View style={{ marginTop: -OVERLAP }}>{floating}</View>
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

export function FloatingCard({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: colors.background,
        borderRadius: 20,
        borderCurve: "continuous",
        padding: 18,
        boxShadow: "0 10px 30px rgba(42, 12, 60, 0.12)",
      }}>
      {children}
    </View>
  );
}

export function SummaryCard({
  items,
  testID,
}: {
  items: { icon: Symbol; label: string; value: string; testID?: string }[];
  testID?: string;
}) {
  return (
    <FloatingCard testID={testID}>
      <View style={{ flexDirection: "row" }}>
        {items.map((item, i) => (
          <View
            key={item.label}
            style={{
              flex: 1,
              gap: 6,
              paddingLeft: i ? 16 : 0,
              marginLeft: i ? 16 : 0,
              borderLeftWidth: i ? 1 : 0,
              borderLeftColor: colors.separator,
            }}>
            <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>{item.label}</Text>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <View style={{ paddingTop: 1 }}>
                <SymbolView name={item.icon} tintColor={brand.primary} size={20} />
              </View>
              <Text
                testID={item.testID}
                selectable
                numberOfLines={3}
                style={{
                  flex: 1,
                  color: colors.label,
                  fontSize: 17,
                  lineHeight: 22,
                  fontWeight: "600",
                  letterSpacing: -0.2,
                  fontVariant: ["tabular-nums"],
                }}>
                {item.value}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </FloatingCard>
  );
}
