import {
  cubicBezier,
  Easing,
  FadeIn,
  FadeInDown,
  FadeInLeft,
  FadeInRight,
  Keyframe,
  ReduceMotion,
  useReducedMotion,
} from "react-native-reanimated";

export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const EASE_OUT_CSS = cubicBezier(0.23, 1, 0.32, 1);

const FADE_REDUCED = FadeIn.duration(160).reduceMotion(ReduceMotion.Never);

/** Opacity only, because the element already pushes the layout; safe under reduced motion. */
export const NOTICE_ENTER = FadeIn.duration(180).easing(EASE_OUT).reduceMotion(ReduceMotion.Never);

/** Waits 300ms so fast loads never flash a spinner, then fades it in. */
export const SPINNER_ENTER = FadeIn.delay(300).duration(200).easing(EASE_OUT).reduceMotion(ReduceMotion.Never);

const SETTLE = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.85 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: EASE_OUT },
}).duration(260);

const STEP_FORWARD = FadeInRight.duration(260).easing(EASE_OUT);
const STEP_BACK = FadeInLeft.duration(260).easing(EASE_OUT);

const RESULT_ENTER = FadeInDown.duration(240)
  .easing(EASE_OUT)
  .withInitialValues({ opacity: 0, transform: [{ translateY: -8 }] });

export const useStepEnter = (back: boolean) => {
  const reduced = useReducedMotion();
  if (reduced) return FADE_REDUCED;
  return back ? STEP_BACK : STEP_FORWARD;
};

export const useResultEnter = () => (useReducedMotion() ? FADE_REDUCED : RESULT_ENTER);

export const useSettleEnter = () => (useReducedMotion() ? NOTICE_ENTER : SETTLE);
