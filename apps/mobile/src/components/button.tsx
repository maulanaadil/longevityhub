import { ActivityIndicator, Text } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { brand, colors } from "@/theme/colors";

type Variant = "primary" | "secondary" | "destructive";

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
};

export function Button({ label, onPress, variant = "primary", loading, disabled, testID }: Props) {
  const inactive = disabled || loading;
  const background = variant === "primary" ? brand.primary : variant === "destructive" ? brand.danger : colors.fill;
  const foreground = variant === "secondary" ? colors.label : brand.onPrimary;
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={{
        minHeight: 50,
        borderRadius: 14,
        borderCurve: "continuous",
        backgroundColor: background,
        opacity: disabled ? 0.45 : 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 20,
        flexDirection: "row",
        gap: 8,
      }}>
      {loading && <ActivityIndicator color={foreground} />}
      <Text style={{ color: foreground, fontSize: 17, fontWeight: "600" }}>{label}</Text>
    </PressableScale>
  );
}
