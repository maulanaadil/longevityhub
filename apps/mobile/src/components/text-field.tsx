import { Text, TextInput, View, type TextInputProps } from "react-native";

import { brand, colors } from "@/theme/colors";

type Props = TextInputProps & { label: string; error?: string; hint?: string };

export function TextField({ label, error, hint, style, ...input }: Props) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: "500" }}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.tertiaryLabel as string}
        accessibilityLabel={label}
        {...input}
        style={[
          {
            minHeight: 48,
            borderRadius: 12,
            borderCurve: "continuous",
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: error ? brand.danger : colors.separator,
            paddingHorizontal: 14,
            fontSize: 17,
            color: colors.label,
          },
          style,
        ]}
      />
      {error ? (
        <Text selectable style={{ color: brand.danger, fontSize: 13 }}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={{ color: colors.tertiaryLabel, fontSize: 13 }}>{hint}</Text>
      ) : null}
    </View>
  );
}
