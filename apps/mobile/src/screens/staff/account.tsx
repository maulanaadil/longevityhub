import { ProfileHeader } from "@/components/avatar";
import { ListRow, ListSection } from "@/components/list";
import { ScreenScroll } from "@/components/screen";
import { SignOutSection } from "@/components/sign-out";
import { StatusPill } from "@/components/status-pill";
import { ROLE_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";

export function StaffAccount() {
  const user = useSession((s) => s.user);
  const roles = user?.roles.map((r) => ROLE_LABEL[r]).join(", ");
  return (
    <ScreenScroll testID="staff-account">
      <ProfileHeader
        name={user?.name ?? user?.email ?? "Staf"}
        subtitle={user?.name ? user.email : null}
        badge={roles ? <StatusPill label={roles} tone="primary" /> : null}
      />
      <ListSection title="Akun staf">
        <ListRow label="Email" value={user?.email} />
        <ListRow label="Telepon" value={user?.phone} />
        <ListRow label="Peran" value={roles} />
      </ListSection>
      <ListSection title="Keamanan" footer="Verifikasi dua langkah wajib untuk semua akun staf.">
        <ListRow label="Verifikasi dua langkah" value={user?.mfaEnabled ? "Aktif" : "Belum aktif"} />
      </ListSection>
      <SignOutSection />
    </ScreenScroll>
  );
}
