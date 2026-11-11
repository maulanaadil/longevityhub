import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { brand, colors } from "@/theme/colors";

type Props = {
  label: string;
  description?: string | null;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
};

export function OptionRow({ label, description, selected, onPress, disabled, testID }: Props) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      selection={!selected}
      style={{
        minHeight: 60,
        borderRadius: 16,
        borderCurve: "continuous",
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? brand.primary : colors.border,
        backgroundColor: selected ? brand.primaryTint : colors.card,
        paddingHorizontal: 20,
        paddingVertical: 16,
        opacity: disabled ? 0.45 : 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.label, fontSize: 17, fontWeight: selected ? "600" : "400" }}>{label}</Text>
        {description ? <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>{description}</Text> : null}
      </View>
      {selected ? (
        <SymbolView
          name={{ ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" }}
          tintColor={brand.primary}
          size={22}
        />
      ) : (
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.border }} />
      )}
    </PressableScale>
  );
}
