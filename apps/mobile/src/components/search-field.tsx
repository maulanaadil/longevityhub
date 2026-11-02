import { SymbolView } from "expo-symbols";
import { TextInput, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { brand, colors } from "@/theme/colors";

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  testID?: string;
};

export function SearchField({ value, onChangeText, placeholder, accessibilityLabel, testID }: Props) {
  return (
    <View
      style={{
        minHeight: 48,
        borderRadius: 14,
        borderCurve: "continuous",
        backgroundColor: colors.fill,
        paddingLeft: 14,
        paddingRight: value ? 4 : 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
      }}>
      <SymbolView
        name={{ ios: "magnifyingglass", android: "search", web: "search" }}
        tintColor={colors.secondaryLabel}
        size={17}
      />
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.tertiaryLabel}
        selectionColor={brand.primary}
        cursorColor={brand.primary}
        accessibilityLabel={accessibilityLabel}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, color: colors.label, fontSize: 17, paddingVertical: 12 }}
      />
      {value ? (
        <PressableScale
          testID={testID ? `${testID}-clear` : undefined}
          accessibilityRole="button"
          accessibilityLabel="Hapus pencarian"
          onPress={() => onChangeText("")}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <SymbolView
            name={{ ios: "xmark.circle.fill", android: "cancel", web: "cancel" }}
            tintColor={colors.tertiaryLabel}
            size={18}
          />
        </PressableScale>
      ) : null}
    </View>
  );
}
