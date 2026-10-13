import { useState, type Ref } from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";

import { brand, colors } from "@/theme/colors";

type Props = TextInputProps & {
  label?: string;
  error?: string;
  hint?: string;
  invalid?: boolean;
  ref?: Ref<TextInput>;
};

export function TextField({ label, error, hint, invalid, style, multiline, onFocus, onBlur, ref, ...input }: Props) {
  const [focused, setFocused] = useState(false);
  const borderColor = error || invalid ? brand.danger : focused ? brand.primary : colors.border;
  return (
    <View style={{ gap: 10 }}>
      {label && <Text style={{ color: colors.secondaryLabel, fontSize: 17 }}>{label}</Text>}
      <TextInput
        ref={ref}
        placeholderTextColor={colors.tertiaryLabel}
        selectionColor={brand.primary}
        cursorColor={brand.primary}
        accessibilityLabel={label ?? input.placeholder}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...input}
        style={[
          {
            minHeight: multiline ? 120 : 60,
            borderRadius: 16,
            borderCurve: "continuous",
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor,
            paddingHorizontal: 20,
            paddingTop: multiline ? 18 : undefined,
            paddingBottom: multiline ? 18 : undefined,
            fontSize: 17,
            color: colors.label,
          },
          style,
        ]}
      />
      {error ? (
        <Text selectable style={{ color: brand.danger, fontSize: 15, lineHeight: 20 }}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 20 }}>{hint}</Text>
      ) : null}
    </View>
  );
}
