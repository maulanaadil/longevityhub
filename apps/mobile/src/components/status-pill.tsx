import type { RegistrationStatus } from "@repo/contracts";
import { Text, View } from "react-native";

import { STATUS_LABEL } from "@/lib/labels";
import { brand } from "@/theme/colors";

const TONE: Record<RegistrationStatus, string> = {
  BELUM_LENGKAP: "#5F6368",
  MENUNGGU_REVIEW: brand.accent,
  PERLU_PERBAIKAN: brand.warning,
  TERVERIFIKASI: brand.success,
  DITOLAK: brand.danger,
};

export function StatusPill({ status, testID }: { status: RegistrationStatus; testID?: string }) {
  const tone = TONE[status];
  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: `${tone}1F`,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}>
      <Text testID={testID} style={{ color: tone, fontSize: 13, fontWeight: "600" }}>
        {STATUS_LABEL[status]}
      </Text>
    </View>
  );
}
