import { ScrollView, Text } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { brand, colors } from "@/theme/colors";

type Props<T extends string> = {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  accessibilityLabel: string;
  testIDPrefix?: string;
  /** Screen padding to bleed through, so the rail scrolls to the screen edge instead of clipping at the gutter. */
  bleed?: number;
};

export function FilterChips<T extends string>({
  value,
  options,
  onChange,
  accessibilityLabel,
  testIDPrefix = "chip",
  bleed = 0,
}: Props<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{ flexGrow: 0, marginHorizontal: -bleed }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: bleed }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <PressableScale
            key={o.value}
            testID={`${testIDPrefix}-${o.value}`}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            selection={!selected}
            style={{
              minHeight: 40,
              paddingHorizontal: 16,
              borderRadius: 999,
              justifyContent: "center",
              borderWidth: 1,
              borderColor: selected ? brand.primary : colors.border,
              backgroundColor: selected ? brand.primary : colors.background,
            }}>
            <Text
              numberOfLines={1}
              style={{
                color: selected ? brand.onPrimary : colors.label,
                fontSize: 15,
                fontWeight: selected ? "600" : "500",
              }}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}
