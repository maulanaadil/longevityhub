import { ScrollView } from "react-native";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { useRegistration } from "@/hooks/use-registration";
import { STATUS_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

export function MemberAccount() {
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const registration = useRegistration();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 140 }}>
      <Card title="Akun">
        <Row label="Telepon" value={user?.phone} />
        <Row label="Email" value={user?.email} />
      </Card>
      <Card title="Keanggotaan">
        <Row label="Status pendaftaran" value={registration.data ? STATUS_LABEL[registration.data.status] : undefined} />
        <Row label="Nomor Member" value={registration.data?.memberNumber} />
      </Card>
      <Button testID="sign-out" label="Keluar" variant="secondary" onPress={() => signOut()} />
    </ScrollView>
  );
}
