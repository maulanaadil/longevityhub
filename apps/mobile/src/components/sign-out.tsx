import Constants from "expo-constants";
import { SymbolView } from "expo-symbols";
import { Alert, Text } from "react-native";

import { ListRow } from "@/components/list";
import { PressableScale } from "@/components/pressable-scale";
import { useSession } from "@/lib/session";
import { brand } from "@/theme/colors";

export function SignOutButton() {
  const signOut = useSession((s) => s.signOut);
  const confirm = () =>
    Alert.alert("Keluar dari akun?", "Anda perlu masuk lagi untuk membuka LongevityHub.", [
      { text: "Batal", style: "cancel" },
      { text: "Keluar", style: "destructive", onPress: () => signOut() },
    ]);
  return (
    <PressableScale
      testID="sign-out"
      accessibilityRole="button"
      accessibilityLabel="Keluar"
      onPress={confirm}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: 36,
        paddingHorizontal: 14,
        borderRadius: 18,
        backgroundColor: "rgba(255,255,255,0.16)",
      }}>
      <SymbolView
        name={{ ios: "rectangle.portrait.and.arrow.right", android: "logout", web: "logout" }}
        tintColor={brand.onPrimary}
        size={16}
      />
      <Text style={{ color: brand.onPrimary, fontSize: 15, fontWeight: "600" }}>Keluar</Text>
    </PressableScale>
  );
}

export function AboutRow() {
  return (
    <ListRow
      label="Tentang aplikasi"
      subtitle={`LongevityHub versi ${Constants.expoConfig?.version ?? "–"}`}
      icon={{ ios: "info.circle.fill", android: "info", web: "info" }}
    />
  );
}
