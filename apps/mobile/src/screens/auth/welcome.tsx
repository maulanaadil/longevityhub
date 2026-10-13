import { Image } from "expo-image";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { useOnboarding } from "@/stores/onboarding";
import { colors, type } from "@/theme/colors";

export function Welcome() {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingHorizontal: 24,
        paddingTop: insets.top + 48,
        paddingBottom: insets.bottom + 24,
        justifyContent: "space-between",
      }}>
      <View style={{ gap: 28 }}>
        <Image
          source={require("@/assets/images/logo.png")}
          accessibilityLabel="Logo Indonesia Longevity Community Hub"
          contentFit="contain"
          style={{ width: 112, height: 112, marginLeft: -12 }}
        />
        <View style={{ gap: 14 }}>
          <Text accessibilityRole="header" style={[type.title, { fontSize: 34, lineHeight: 40 }]}>
            Indonesia Longevity Community Hub
          </Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 17, lineHeight: 24 }}>
            Daftar sebagai member dalam beberapa langkah singkat. Admin Hub akan memverifikasi data Anda, lalu dokter
            melakukan skrining awal.
          </Text>
        </View>
      </View>
      <View style={{ gap: 12 }}>
        <Button
          testID="welcome-sign-up"
          label="Daftar sebagai Member"
          onPress={() => {
            useOnboarding.getState().reset();
            router.push("/onboarding");
          }}
        />
        <Button testID="welcome-sign-in" label="Masuk" variant="outline" onPress={() => router.push("/sign-in")} />
      </View>
    </View>
  );
}
