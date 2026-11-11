import { useState } from "react";
import { Text, View } from "react-native";

import { choiceOf, OTHER_LABEL } from "../choice";
import { brand, colors } from "../tokens";
import { PressableScale } from "./pressable-scale";
import { TextField } from "./text-field";

type Props = {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  otherLabel: string;
  otherPlaceholder?: string;
  maxLength?: number;
  clearable?: boolean;
  error?: string;
  testID?: string;
};

export function ChoiceField({
  label,
  options,
  value,
  onChange,
  otherLabel,
  otherPlaceholder,
  maxLength,
  clearable = false,
  error,
  testID,
}: Props) {
  const saved = choiceOf(value, options);
  const [writing, setWriting] = useState(saved.other);
  const [focusOther, setFocusOther] = useState(false);
  const other = writing || saved.other;

  return (
    <View testID={testID} style={{ gap: 10 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 17 }}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((option, i) => (
          <Option
            key={option}
            testID={testID && `${testID}-option-${i}`}
            label={option}
            selected={!other && saved.option === option}
            invalid={!!error && !other}
            onPress={() => {
              setWriting(false);
              onChange(clearable && !other && saved.option === option ? "" : option);
            }}
          />
        ))}
        <Option
          testID={testID && `${testID}-other`}
          label={OTHER_LABEL}
          selected={other}
          invalid={!!error && !other}
          onPress={() => {
            if (other) {
              if (!clearable) return;
              setWriting(false);
              onChange("");
              return;
            }
            setWriting(true);
            setFocusOther(true);
            onChange("");
          }}
        />
      </View>
      {other ? (
        <TextField
          testID={testID && `${testID}-other-input`}
          label={otherLabel}
          placeholder={otherPlaceholder}
          maxLength={maxLength}
          autoFocus={focusOther}
          value={value}
          onChangeText={onChange}
          error={error}
        />
      ) : error ? (
        <Text selectable style={{ color: brand.danger, fontSize: 15, lineHeight: 20 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function ChoiceChips<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  testID,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {options.map((o) => (
        <Option
          key={o.value}
          testID={testID && `${testID}-${o.value}`}
          label={o.label}
          selected={value === o.value}
          disabled={disabled}
          onPress={() => onChange(o.value)}
        />
      ))}
    </View>
  );
}

function Option({
  label,
  selected,
  invalid = false,
  disabled = false,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  invalid?: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      selection={!selected}
      containerStyle={{ flexGrow: 1 }}
      style={{
        opacity: disabled ? 0.5 : 1,
        minHeight: 44,
        paddingHorizontal: 16,
        paddingVertical: 10,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 14,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: selected ? brand.primary : invalid ? brand.danger : colors.border,
        backgroundColor: selected ? brand.primary : colors.card,
      }}>
      <Text style={{ color: selected ? brand.onPrimary : colors.label, fontSize: 15, fontWeight: selected ? "600" : "400" }}>
        {label}
      </Text>
    </PressableScale>
  );
}
