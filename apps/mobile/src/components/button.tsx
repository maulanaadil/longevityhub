import { ActivityIndicator, Text } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { brand, colors } from "@/theme/colors";

type Variant = "primary" | "secondary" | "destructive" | "outline";

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
};

const PALETTE: Record<Variant, { background: string; foreground: string; border?: string }> = {
  primary: { background: brand.primary, foreground: brand.onPrimary },
  secondary: { background: brand.primaryTint, foreground: brand.primary },
  destructive: { background: brand.danger, foreground: brand.onPrimary },
  outline: { background: colors.background, foreground: colors.label, border: colors.border },
};

export function Button({ label, onPress, variant = "primary", loading, disabled, testID }: Props) {
  const inactive = disabled || loading;
  const { background, foreground, border } = PALETTE[variant];
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={{
        minHeight: 54,
        paddingVertical: 12,
        borderRadius: 14,
        borderCurve: "continuous",
        backgroundColor: background,
        borderWidth: border ? 1 : 0,
        borderColor: border,
        opacity: disabled ? 0.4 : 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 24,
        flexDirection: "row",
        gap: 8,
      }}>
      {loading && <ActivityIndicator color={foreground} />}
      <Text style={{ color: foreground, fontSize: 17, fontWeight: "600" }}>{label}</Text>
    </PressableScale>
  );
}
