import type { ReactNode } from "react";

import { PressableScale } from "@/components/pressable-scale";
import { brand, colors } from "@/theme/colors";

export function Chip({
  label,
  selected,
  onPress,
  testID,
  children,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      selection={!selected}
      style={{
        minWidth: 76,
        minHeight: 48,
        paddingHorizontal: 14,
        paddingVertical: 10,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        borderRadius: 14,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: selected ? brand.primary : colors.border,
        backgroundColor: selected ? brand.primary : colors.card,
      }}>
      {children}
    </PressableScale>
  );
}
