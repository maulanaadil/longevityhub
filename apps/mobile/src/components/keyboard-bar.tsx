import type { ComponentProps } from "react";
import { Pressable } from "react-native";
import { DefaultKeyboardToolbarTheme, KeyboardToolbar } from "react-native-keyboard-controller";

import { brand } from "@/theme/colors";

export const KEYBOARD_BAR_HEIGHT = 42;

const theme = { ...DefaultKeyboardToolbarTheme, light: { ...DefaultKeyboardToolbarTheme.light, primary: brand.primary } };

/** The library hard-codes English screen-reader labels, so each button is relabelled by its testID. */
const LABELS: Record<string, { label: string; hint: string }> = {
  "keyboard.toolbar.previous": { label: "Kolom sebelumnya", hint: "Pindah ke kolom sebelumnya" },
  "keyboard.toolbar.next": { label: "Kolom berikutnya", hint: "Pindah ke kolom berikutnya" },
  "keyboard.toolbar.done": { label: "Selesai", hint: "Menutup keyboard" },
};

const BarButton: NonNullable<ComponentProps<typeof KeyboardToolbar.Done>["button"]> = ({
  children,
  onPress,
  disabled,
  testID,
  style,
}) => (
  <Pressable
    testID={testID}
    accessibilityRole="button"
    accessibilityLabel={LABELS[testID]?.label}
    accessibilityHint={LABELS[testID]?.hint}
    accessibilityState={{ disabled }}
    disabled={disabled}
    hitSlop={8}
    onPress={onPress}
    style={({ pressed }) => [style, { opacity: pressed ? 0.5 : 1 }]}>
    {children}
  </Pressable>
);

/** Number and phone pads have no return key, so they get field arrows and "Selesai". */
export function KeyboardBar() {
  return (
    <KeyboardToolbar theme={theme}>
      <KeyboardToolbar.Prev button={BarButton} />
      <KeyboardToolbar.Next button={BarButton} />
      <KeyboardToolbar.Done button={BarButton} text="Selesai" />
    </KeyboardToolbar>
  );
}
