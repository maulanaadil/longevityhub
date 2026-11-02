import { Text, View } from "react-native";

import { brand, colors } from "@/theme/colors";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger";

const TONES: Record<Tone, { background: string; foreground: string }> = {
  neutral: { background: colors.fill, foreground: colors.secondaryLabel },
  primary: { background: brand.primaryTint, foreground: brand.primary },
  success: { background: brand.successTint, foreground: brand.success },
  warning: { background: brand.warningTint, foreground: brand.warning },
  danger: { background: brand.dangerTint, foreground: brand.danger },
};

export const toneColors = (tone: Tone) => TONES[tone];

export function StatusPill({ label, tone = "neutral", testID }: { label: string; tone?: Tone; testID?: string }) {
  const { background, foreground } = TONES[tone];
  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: background,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 5,
      }}>
      <Text testID={testID} style={{ color: foreground, fontSize: 13, fontWeight: "600" }}>
        {label}
      </Text>
    </View>
  );
}
