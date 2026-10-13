import { Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors } from "@/theme/colors";

type Props<T extends string> = {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  testIDPrefix?: string;
};

export function Segmented<T extends string>({ value, options, onChange, testIDPrefix = "filter" }: Props<T>) {
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        backgroundColor: colors.fill,
        borderRadius: 999,
        padding: 4,
        gap: 4,
      }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <PressableScale
            key={o.value}
            testID={`${testIDPrefix}-${o.value}`}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            containerStyle={{ flex: 1 }}
            style={{
              height: 40,
              borderRadius: 999,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: selected ? colors.background : "transparent",
              boxShadow: selected ? "0 1px 3px rgba(26, 26, 26, 0.08)" : undefined,
            }}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{ color: selected ? colors.label : colors.secondaryLabel, fontSize: 15, fontWeight: selected ? "600" : "500" }}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}
