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
        paddingTop: insets.top + 24,
        paddingBottom: insets.bottom + 24,
      }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 28 }}>
        <Image
          source={require("@/assets/images/logo.png")}
          accessibilityLabel="Logo Indonesia Longevity Community Hub"
          contentFit="contain"
          style={{ width: 132, height: 132 }}
        />
        <View style={{ gap: 10, alignItems: "center" }}>
          <Text accessibilityRole="header" style={[type.title, { textAlign: "center" }]}>
            Selamat Datang
          </Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 17, lineHeight: 24, textAlign: "center", maxWidth: 320 }}>
            Indonesia Longevity Community Hub. Daftar sebagai member dalam beberapa langkah singkat, lalu Admin Hub dan
            dokter akan mendampingi Anda.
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
        <Button testID="welcome-sign-in" label="Sudah punya akun? Masuk" variant="secondary" onPress={() => router.push("/sign-in")} />
      </View>
    </View>
  );
}
