import type { ReactNode } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";

import { colors, type } from "@/theme/colors";

type CardProps = {
  title?: string;
  children: ReactNode;
  footer?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export function Card({ title, children, footer, testID, style }: CardProps) {
  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: colors.card,
          borderRadius: 20,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: colors.separator,
          padding: 20,
          gap: 14,
        },
        style,
      ]}>
      {title && <Text style={{ color: colors.secondaryLabel, fontSize: 15, fontWeight: "500" }}>{title}</Text>}
      {children}
      {footer && <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>{footer}</Text>}
    </View>
  );
}

export function Row({ label, value, testID }: { label: string; value: string | null | undefined; testID?: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>{label}</Text>
      <Text
        testID={testID}
        selectable
        style={{ color: colors.label, fontSize: 15, fontWeight: "500", flexShrink: 1, textAlign: "right" }}>
        {value || "–"}
      </Text>
    </View>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <Text style={{ color: colors.secondaryLabel, fontSize: 15, fontWeight: "500", marginTop: 8 }}>{children}</Text>;
}

export function Heading({ children }: { children: string }) {
  return <Text style={type.headline}>{children}</Text>;
}

export function Body({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <Text testID={testID} selectable style={type.subhead}>
      {children}
    </Text>
  );
}
