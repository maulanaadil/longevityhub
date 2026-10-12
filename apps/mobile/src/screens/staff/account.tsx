import { ScrollView } from "react-native";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { ROLE_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

export function StaffAccount() {
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 140 }}>
      <Card title="Akun staf">
        <Row label="Email" value={user?.email} />
        <Row label="Peran" value={user?.roles.map((r) => ROLE_LABEL[r]).join(", ")} />
        <Row label="Verifikasi dua langkah" value={user?.mfaEnabled ? "Aktif" : "Belum aktif"} />
      </Card>
      <Button testID="sign-out" label="Keluar" variant="secondary" onPress={() => signOut()} />
    </ScrollView>
  );
}
