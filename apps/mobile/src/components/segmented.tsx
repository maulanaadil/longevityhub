import { ScrollView, Text } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors } from "@/theme/colors";

type Props<T extends string> = {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  testIDPrefix?: string;
};

/** Segments grow to share the width and scroll sideways when labels don't fit, so text never shrinks. */
export function Segmented<T extends string>({ value, options, onChange, testIDPrefix = "filter" }: Props<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={{ flexGrow: 0, backgroundColor: colors.fill, borderRadius: 999 }}
      contentContainerStyle={{ flexGrow: 1, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <PressableScale
            key={o.value}
            testID={`${testIDPrefix}-${o.value}`}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            selection={!selected}
            containerStyle={{ flexGrow: 1 }}
            style={{
              minHeight: 40,
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 999,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: selected ? colors.background : "transparent",
              boxShadow: selected ? "0 1px 3px rgba(26, 26, 26, 0.08)" : undefined,
            }}>
            <Text
              numberOfLines={1}
              style={{ color: selected ? colors.label : colors.secondaryLabel, fontSize: 15, fontWeight: selected ? "600" : "500" }}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}
