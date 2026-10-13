import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title } from "@/components/header";
import { ScreenScroll } from "@/components/screen";
import { ROLE_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";

export function StaffAccount() {
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  return (
    <ScreenScroll testID="staff-account">
      <Title>Akun</Title>
      <Card title="Akun staf">
        <Row label="Email" value={user?.email} />
        <Row label="Telepon" value={user?.phone} />
        <Row label="Peran" value={user?.roles.map((r) => ROLE_LABEL[r]).join(", ")} />
        <Row label="Verifikasi dua langkah" value={user?.mfaEnabled ? "Aktif" : "Belum aktif"} />
      </Card>
      <Button testID="sign-out" label="Keluar" variant="outline" onPress={() => signOut()} />
    </ScreenScroll>
  );
}
