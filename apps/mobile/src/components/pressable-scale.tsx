import { useState, type ReactNode } from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";

const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);

type Props = Omit<PressableProps, "children" | "style"> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
};

/** Press feedback on press-in: 3% scale, 120ms strong ease-out (animate-expo recipe). */
export function PressableScale({ children, style, containerStyle, disabled, ...rest }: Props) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  return (
    <Pressable
      {...rest}
      style={containerStyle}
      disabled={disabled}
      hitSlop={8}
      pressRetentionOffset={16}
      onPressIn={(e) => {
        setPressed(true);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        rest.onPressOut?.(e);
      }}>
      <Animated.View
        style={[
          {
            transform: [{ scale: pressed && !reduced && !disabled ? 0.97 : 1 }],
            transitionProperty: "transform",
            transitionDuration: 120,
            transitionTimingFunction: EASE_OUT,
          },
          style,
        ]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
