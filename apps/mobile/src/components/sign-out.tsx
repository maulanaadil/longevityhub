import Constants from "expo-constants";
import { Alert, Text, View } from "react-native";

import { ListRow, ListSection } from "@/components/list";
import { useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

export function SignOutSection() {
  const signOut = useSession((s) => s.signOut);
  const confirm = () =>
    Alert.alert("Keluar dari akun?", "Anda perlu masuk lagi untuk membuka LongevityHub.", [
      { text: "Batal", style: "cancel" },
      { text: "Keluar", style: "destructive", onPress: () => signOut() },
    ]);
  return (
    <View style={{ gap: 16 }}>
      <ListSection>
        <ListRow
          testID="sign-out"
          label="Keluar"
          icon={{ ios: "rectangle.portrait.and.arrow.right", android: "logout", web: "logout" }}
          destructive
          onPress={confirm}
        />
      </ListSection>
      <Text style={{ color: colors.tertiaryLabel, fontSize: 13, textAlign: "center" }}>
        {`LongevityHub ${Constants.expoConfig?.version ?? ""}`.trim()}
      </Text>
    </View>
  );
}
