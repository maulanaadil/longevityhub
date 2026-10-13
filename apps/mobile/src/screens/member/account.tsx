import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title } from "@/components/header";
import { PassportDataSummary } from "@/components/profile";
import { ScreenScroll } from "@/components/screen";
import { useRegistration } from "@/hooks/use-registration";
import { formatLocalDate } from "@/lib/format";
import { MEMBERSHIP_STATUS_LABEL, STATUS_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";

export function MemberAccount() {
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const profile = useRegistration().data;
  const membership = profile?.membership;

  return (
    <ScreenScroll testID="member-account">
      <Title>Akun</Title>
      <Card title="Data diri">
        <Row label="Nama" value={profile?.fullName} />
        <Row label="Telepon" value={profile?.phone ?? user?.phone} />
        <Row label="Email" value={user?.email} />
      </Card>
      {profile && <PassportDataSummary profile={profile} />}
      <Card title="Keanggotaan">
        <Row label="Hub" value={profile?.hubName} />
        <Row label="Status" value={profile ? STATUS_LABEL[profile.status] : "Belum melengkapi data"} />
        <Row label="Member ID" value={profile?.memberNumber} testID="account-member-number" />
        {membership && (
          <>
            <Row label="Paket" value={membership.packageName} />
            <Row label="Membership" value={MEMBERSHIP_STATUS_LABEL[membership.status]} />
            <Row label="Berlaku hingga" value={formatLocalDate(membership.endDate)} />
            <Row label="Nomor Paspor Sehat" value={membership.passportNumber} testID="account-passport-number" />
          </>
        )}
      </Card>
      <Button testID="sign-out" label="Keluar" variant="outline" onPress={() => signOut()} />
    </ScreenScroll>
  );
}
