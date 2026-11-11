import { Presets, Settings } from "react-native-pulsar";

/** Pulsar plays a sound with every haptic in debug and simulator builds. */
Settings.enableSound(false);

export const haptic = {
  selection: () => Presets.System.selection(),
  success: () => Presets.System.notificationSuccess(),
  warning: () => Presets.System.notificationWarning(),
  error: () => Presets.System.notificationError(),
  /** Confirms an action that cannot be undone, such as a rejection or a cancellation. */
  destructive: () => Presets.System.impactMedium(),
  /** Reserved for rare milestones, such as a payment going through, so it keeps its weight. */
  celebrate: () => Presets.chime(),
};
