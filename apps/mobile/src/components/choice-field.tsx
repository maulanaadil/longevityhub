import { Host, Picker } from "@expo/ui";
import { Text, View } from "react-native";

import { colors } from "@/theme/colors";

type Props<T extends string> = {
  label: string;
  value: T | undefined;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  placeholder?: string;
  testID?: string;
};

const EMPTY = "__none__";

export function ChoiceField<T extends string>({ label, value, options, onChange, placeholder = "Pilih", testID }: Props<T>) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: "500" }}>{label}</Text>
      <View
        style={{
          borderRadius: 12,
          borderCurve: "continuous",
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.separator,
          paddingHorizontal: 6,
          paddingVertical: 4,
          alignItems: "flex-start",
        }}>
        <Host matchContents>
          <Picker
            testID={testID}
            selectedValue={value ?? EMPTY}
            onValueChange={(v) => {
              if (v !== EMPTY) onChange(v as T);
            }}>
            {value === undefined && <Picker.Item label={placeholder} value={EMPTY} />}
            {options.map((o) => (
              <Picker.Item key={o.value} label={o.label} value={o.value} />
            ))}
          </Picker>
        </Host>
      </View>
    </View>
  );
}
