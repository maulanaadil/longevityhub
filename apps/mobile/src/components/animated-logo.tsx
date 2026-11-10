import { Image } from "expo-image";
import { useRef } from "react";
import { View } from "react-native";
import Animated from "react-native-reanimated";

import { EASE_OUT_CSS } from "@/lib/motion";

type Box = { x: number; y: number; w: number; h: number };
type Step = { rotate: string } | { scale: number } | { translateY: number };
type Layer = Box & {
  source: number;
  /** Pivot inside the layer, in percent, so each part grows from where it attaches. */
  origin: [number, number];
  delay: number;
  duration: number;
  start: (size: number) => Step[];
};

const center = (box: Box): [number, number] => [((0.5 - box.x) / box.w) * 100, ((0.5 - box.y) / box.h) * 100];

const BODY_BOX = { x: 0.1105, y: 0.1055, w: 0.739, h: 0.821 };
const DOTS: Box[] = [
  { x: 0.827, y: 0.606, w: 0.036, h: 0.038 },
  { x: 0.842, y: 0.539, w: 0.0385, h: 0.04 },
  { x: 0.844, y: 0.4755, w: 0.04, h: 0.044 },
  { x: 0.8355, y: 0.4045, w: 0.0425, h: 0.0455 },
  { x: 0.81, y: 0.33, w: 0.0455, h: 0.0475 },
  { x: 0.7645, y: 0.249, w: 0.051, h: 0.0525 },
  { x: 0.7025, y: 0.177, w: 0.0545, h: 0.0575 },
  { x: 0.6205, y: 0.122, w: 0.062, h: 0.0665 },
  { x: 0.5135, y: 0.0795, w: 0.085, h: 0.092 },
];
const DOT_SOURCES = [
  require("@/assets/images/logo-layers/dot-1.png"),
  require("@/assets/images/logo-layers/dot-2.png"),
  require("@/assets/images/logo-layers/dot-3.png"),
  require("@/assets/images/logo-layers/dot-4.png"),
  require("@/assets/images/logo-layers/dot-5.png"),
  require("@/assets/images/logo-layers/dot-6.png"),
  require("@/assets/images/logo-layers/dot-7.png"),
  require("@/assets/images/logo-layers/dot-8.png"),
  require("@/assets/images/logo-layers/dot-9.png"),
];

const leaf = (box: Box, source: number, origin: [number, number], delay: number): Layer => ({
  ...box,
  source,
  origin,
  delay,
  duration: 420,
  start: () => [{ rotate: "-16deg" }, { scale: 0.4 }],
});

/** Boxes are fractions of the logo canvas; delays follow the reading order: hand, leaves, figure, dots. */
const LAYERS: Layer[] = [
  {
    ...BODY_BOX,
    source: require("@/assets/images/logo-layers/body.png"),
    origin: center(BODY_BOX),
    delay: 0,
    duration: 560,
    start: () => [{ rotate: "-14deg" }, { scale: 0.9 }],
  },
  leaf({ x: 0.213, y: 0.4655, w: 0.238, h: 0.1785 }, require("@/assets/images/logo-layers/leaf-bottom.png"), [92, 80], 180),
  leaf({ x: 0.265, y: 0.2265, w: 0.1705, h: 0.176 }, require("@/assets/images/logo-layers/leaf-top.png"), [90, 92], 260),
  {
    x: 0.466,
    y: 0.3055,
    w: 0.108,
    h: 0.1165,
    source: require("@/assets/images/logo-layers/head.png"),
    origin: [50, 50],
    delay: 360,
    duration: 380,
    start: (size) => [{ translateY: size * 0.06 }, { scale: 0.85 }],
  },
  ...DOTS.map((box, i) => ({
    ...box,
    source: DOT_SOURCES[i]!,
    origin: [50, 50] as [number, number],
    delay: 440 + i * 45,
    duration: 280,
    start: () => [{ scale: 0.5 }],
  })),
];

export const LOGO_ASSEMBLE_MS = Math.max(...LAYERS.map((l) => l.delay + l.duration));

/** iOS skips drawing fully transparent layers, so at 0 the images would only decode once the build-up had begun. */
const PRERENDER_OPACITY = 0.01;

/** `hidden` keeps every part invisible while it renders; `assemble` then plays the build-up from the first frame. */
export type LogoPhase = "still" | "hidden" | "assemble";

export function AnimatedLogo({ size, phase, onShown }: { size: number; phase: LogoPhase; onShown?: () => void }) {
  const shown = useRef(0);
  const onLayerShown = () => {
    shown.current += 1;
    if (shown.current === LAYERS.length) onShown?.();
  };
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Logo Indonesia Longevity Community Hub"
      style={{ width: size, height: size }}>
      {LAYERS.map((layer) => (
        <Animated.View
          key={layer.source}
          style={[
            {
              position: "absolute",
              left: layer.x * size,
              top: layer.y * size,
              width: layer.w * size,
              height: layer.h * size,
              transformOrigin: `${layer.origin[0]}% ${layer.origin[1]}% 0`,
            },
            phase === "hidden" && { opacity: PRERENDER_OPACITY },
            phase === "assemble" && {
              animationName: {
                from: { opacity: 0, transform: layer.start(size) },
                to: { opacity: 1, transform: layer.start(size).map(rest) },
              },
              animationDuration: layer.duration,
              animationDelay: layer.delay,
              animationTimingFunction: EASE_OUT_CSS,
              animationFillMode: "both",
            },
          ]}>
          <Image source={layer.source} contentFit="contain" onDisplay={onLayerShown} style={{ width: "100%", height: "100%" }} />
        </Animated.View>
      ))}
    </View>
  );
}

/** Keyframe interpolation needs the resting transform to mirror the starting one entry by entry. */
const rest = (step: Step): Step => {
  if ("rotate" in step) return { rotate: "0deg" };
  if ("scale" in step) return { scale: 1 };
  return { translateY: 0 };
};
