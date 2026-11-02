import { View } from "react-native";

import { HeaderProfile } from "@/components/avatar";
import { BrandHeader, BrandScreen, SummaryCard } from "@/components/brand-header";
import { ListRow, ListSection } from "@/components/list";
import { NotificationBell } from "@/components/notification-bell";
import { AboutRow, SignOutButton } from "@/components/sign-out";
import { ROLE_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";

export function StaffAccount() {
  const user = useSession((s) => s.user);
  const roles = user?.roles.map((r) => ROLE_LABEL[r]).join(", ") ?? "–";
  return (
    <BrandScreen
      testID="staff-account"
      header={
        <BrandHeader
          right={
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <NotificationBell onBrand />
              <SignOutButton />
            </View>
          }>
          <HeaderProfile name={user?.name ?? user?.email ?? "Staf"} caption={user?.name ? user.email : user?.phone} />
        </BrandHeader>
      }
      floating={
        <SummaryCard
          items={[
            { icon: { ios: "person.badge.key.fill", android: "badge", web: "badge" }, label: "Peran", value: roles },
            {
              icon: { ios: "lock.shield.fill", android: "shield", web: "shield" },
              label: "Verifikasi dua langkah",
              value: user?.mfaEnabled ? "Aktif" : "Belum aktif",
            },
          ]}
        />
      }>
      <ListSection title="Akun staf">
        <ListRow label="Email" value={user?.email} />
        <ListRow label="Telepon" value={user?.phone} />
        <ListRow label="Peran" value={roles} />
      </ListSection>
      <ListSection title="Lainnya" footer="Verifikasi dua langkah wajib untuk semua akun staf.">
        <AboutRow />
      </ListSection>
    </BrandScreen>
  );
}
