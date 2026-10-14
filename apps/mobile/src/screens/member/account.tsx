import { router } from "expo-router";

import { ProfileHeader } from "@/components/avatar";
import { ListRow, ListSection } from "@/components/list";
import { RegistrationStatusPill } from "@/components/profile";
import { ScreenScroll } from "@/components/screen";
import { SignOutSection } from "@/components/sign-out";
import { useRegistration } from "@/hooks/use-registration";
import { formatLocalDate } from "@/lib/format";
import { COMMUNICATION_PREFERENCE_LABEL, MEMBERSHIP_STATUS_LABEL, PERIOD_LABEL, SEX_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";

export function MemberAccount() {
  const user = useSession((s) => s.user);
  const profile = useRegistration().data;
  const membership = profile?.membership;
  const contact = profile?.emergencyContact;

  return (
    <ScreenScroll testID="member-account">
      <ProfileHeader
        name={profile?.fullName ?? user?.email ?? "Member"}
        subtitle={profile?.memberNumber ?? profile?.hubName}
        badge={profile ? <RegistrationStatusPill profile={profile} testID="account-status" /> : null}
      />

      <ListSection title="Data pribadi">
        <ListRow label="Telepon" value={profile?.phone ?? user?.phone} />
        <ListRow label="Email" value={user?.email} />
        {profile && <ListRow label="Tanggal lahir" value={formatLocalDate(profile.birthDate)} />}
        {profile && <ListRow label="Jenis kelamin" value={SEX_LABEL[profile.sex]} />}
      </ListSection>

      {profile?.status === "TERVERIFIKASI" && (
        <ListSection
          title="Paspor Sehat & kontak darurat"
          footer="Dicetak di Paspor Sehat dan hanya dipakai untuk menghubungi Anda atau keluarga saat darurat.">
          <ListRow label="Alamat" value={profile.address} multiline />
          <ListRow
            label="Preferensi komunikasi"
            value={profile.communicationPreference && COMMUNICATION_PREFERENCE_LABEL[profile.communicationPreference]}
          />
          <ListRow label="Kontak darurat" value={contact && `${contact.name} (${contact.relationship})`} />
          <ListRow label="Nomor HP darurat" value={contact?.phone} />
          <ListRow
            testID="account-passport-data-edit"
            label={profile.passportDataComplete ? "Ubah data" : "Lengkapi data"}
            icon={{ ios: "pencil", android: "edit", web: "edit" }}
            onPress={() => router.push("/account/passport-data")}
          />
        </ListSection>
      )}

      <ListSection title="Keanggotaan">
        <ListRow label="Hub" value={profile?.hubName} />
        <ListRow label="Member ID" value={profile?.memberNumber} testID="account-member-number" />
        {membership && [
          <ListRow key="package" label="Paket" value={`${membership.packageName} · ${PERIOD_LABEL[membership.period]}`} />,
          <ListRow key="status" label="Membership" value={MEMBERSHIP_STATUS_LABEL[membership.status]} />,
          <ListRow key="end" label="Berlaku hingga" value={formatLocalDate(membership.endDate)} />,
          <ListRow key="coach" label="Health Coach" value={membership.coach?.name ?? "Belum ditentukan"} />,
          <ListRow
            key="passport"
            label="Paspor Sehat"
            value={membership.passportNumber}
            testID="account-passport-number"
          />,
        ]}
      </ListSection>

      <SignOutSection />
    </ScreenScroll>
  );
}
