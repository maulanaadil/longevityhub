import { router } from "expo-router";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { brand, colors } from "@/theme/colors";

export function Welcome() {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingHorizontal: 24,
        paddingTop: insets.top + 72,
        paddingBottom: insets.bottom + 16,
        justifyContent: "space-between",
      }}>
      <View style={{ gap: 20 }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 20,
            borderCurve: "continuous",
            backgroundColor: brand.primary,
            alignItems: "center",
            justifyContent: "center",
          }}>
          <Text style={{ color: brand.onPrimary, fontSize: 22, fontWeight: "700" }}>LH</Text>
        </View>
        <Text style={{ color: colors.label, fontSize: 34, fontWeight: "700", letterSpacing: -0.4 }}>
          Indonesia Longevity Community Hub
        </Text>
        <Text style={{ color: colors.secondaryLabel, fontSize: 17, lineHeight: 24 }}>
          Daftar sebagai member, lengkapi data Anda, dan petugas Hub akan meninjau pendaftaran Anda.
        </Text>
      </View>
      <View style={{ gap: 12 }}>
        <Button testID="welcome-sign-up" label="Daftar sebagai Member" onPress={() => router.push("/sign-up")} />
        <Button testID="welcome-sign-in" label="Masuk" variant="secondary" onPress={() => router.push("/sign-in")} />
      </View>
    </View>
  );
}
