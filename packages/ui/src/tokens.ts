export const brand = {
  primary: "#5E1A86",
  primaryPressed: "#4A146B",
  primaryTint: "#F3ECF8",
  onPrimary: "#FFFFFF",
  accent: "#3E8E2F",
  accentLight: "#8DB43A",
  success: "#3E8E2F",
  successTint: "#EEF6E6",
  warning: "#B7791F",
  warningTint: "#FBF3E6",
  danger: "#C6283A",
  dangerTint: "#FBEAEC",
};

/** Calendar categories; kept apart from brand and status hues so a category never reads as a state. */
export const category = {
  visit: "#2563EB",
  visitTint: "#EAF1FE",
  coaching: "#0F766E",
  coachingTint: "#E3F3F1",
  community: "#BE185D",
  communityTint: "#FCEAF3",
};

export const colors = {
  label: "#1A1A1A",
  secondaryLabel: "#6B6B6B",
  tertiaryLabel: "#9B9BA1",
  separator: "#EEEEF0",
  border: "#E3E3E6",
  background: "#FFFFFF",
  card: "#FFFFFF",
  fill: "#F2F2F4",
  track: "#EEEEF0",
  surface: "#F7F5FA",
  hairline: "rgba(26, 26, 26, 0.06)",
};

export const type = {
  title: { fontSize: 30, fontWeight: "600", letterSpacing: -0.6, lineHeight: 36, color: colors.label },
  headline: { fontSize: 20, fontWeight: "600", letterSpacing: -0.3, color: colors.label },
  section: { fontSize: 18, fontWeight: "600", letterSpacing: -0.2, color: colors.label },
  body: { fontSize: 17, lineHeight: 24, color: colors.label },
  subhead: { fontSize: 15, lineHeight: 21, color: colors.secondaryLabel },
  caption: { fontSize: 13, lineHeight: 18, color: colors.secondaryLabel },
} as const;
