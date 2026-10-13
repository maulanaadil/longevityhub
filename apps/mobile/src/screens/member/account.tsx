import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title } from "@/components/header";
import { ScreenScroll } from "@/components/screen";
import { useRegistration } from "@/hooks/use-registration";
import { STATUS_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";

export function MemberAccount() {
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const profile = useRegistration().data;

  return (
    <ScreenScroll testID="member-account">
      <Title>Akun</Title>
      <Card title="Data diri">
        <Row label="Nama" value={profile?.fullName} />
        <Row label="Telepon" value={profile?.phone ?? user?.phone} />
        <Row label="Email" value={user?.email} />
      </Card>
      <Card title="Keanggotaan">
        <Row label="Hub" value={profile?.hubName} />
        <Row label="Status" value={profile ? STATUS_LABEL[profile.status] : "Belum melengkapi data"} />
        <Row label="Member ID" value={profile?.memberNumber} testID="account-member-number" />
      </Card>
      <Button testID="sign-out" label="Keluar" variant="outline" onPress={() => signOut()} />
    </ScreenScroll>
  );
}
