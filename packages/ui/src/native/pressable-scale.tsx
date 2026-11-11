import { createAnimatedPressable, type CustomPressableProps } from "pressto";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Easing, useReducedMotion, withTiming } from "react-native-reanimated";

import { haptic } from "./haptics";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const PRESSED_SCALE = 0.97;

/** Press lands fast and releases slowly, so the control feels like it gives under the finger. */
const ScaleOnPress = createAnimatedPressable((_progress, { isPressed, config }) => {
  "worklet";
  return {
    transform: [
      { scale: withTiming(isPressed ? config.minScale : 1, { duration: isPressed ? 100 : 220, easing: EASE_OUT }) },
    ],
  };
});

type Props = Omit<CustomPressableProps, "children" | "style" | "onPress"> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  onPress?: () => void;
  /** Ticks like a picker for controls that choose between options. */
  selection?: boolean;
};

export function PressableScale({ children, style, containerStyle, onPress, selection, ...rest }: Props) {
  const reduced = useReducedMotion();
  return (
    <ScaleOnPress
      {...rest}
      hitSlop={rest.hitSlop ?? 8}
      rippleColor={rest.rippleColor ?? "transparent"}
      config={{ minScale: reduced ? 1 : PRESSED_SCALE }}
      style={[containerStyle, style]}
      onPress={() => {
        if (selection) haptic.selection();
        onPress?.();
      }}>
      {children}
    </ScaleOnPress>
  );
}
