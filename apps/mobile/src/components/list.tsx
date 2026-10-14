import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Children, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { brand, colors } from "@/theme/colors";

type Symbol = SymbolViewProps["name"];

export const CHEVRON: Symbol = { ios: "chevron.right", android: "chevron_right", web: "chevron_right" };

export function ListSection({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <View style={{ gap: 8 }}>
      {title && (
        <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: "600", marginLeft: 4 }}>
          {title.toUpperCase()}
        </Text>
      )}
      <View
        style={{
          backgroundColor: colors.card,
          borderRadius: 20,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: colors.separator,
          overflow: "hidden",
        }}>
        {rows.map((row, i) => (
          <View key={i} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.separator }}>
            {row}
          </View>
        ))}
      </View>
      {footer && <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18, marginLeft: 4 }}>{footer}</Text>}
    </View>
  );
}

type RowProps = {
  label: string;
  value?: string | null;
  icon?: Symbol;
  onPress?: () => void;
  destructive?: boolean;
  multiline?: boolean;
  testID?: string;
};

export function ListRow({ label, value, icon, onPress, destructive, multiline, testID }: RowProps) {
  const tint = destructive ? brand.danger : colors.label;
  const body = (
    <View
      style={{
        minHeight: 52,
        paddingHorizontal: 16,
        paddingVertical: 14,
        flexDirection: multiline ? "column" : "row",
        alignItems: multiline ? "flex-start" : "center",
        gap: multiline ? 4 : 12,
      }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 0 }}>
        {icon && <SymbolView name={icon} tintColor={destructive ? brand.danger : brand.primary} size={20} />}
        <Text style={{ color: multiline ? colors.secondaryLabel : tint, fontSize: multiline ? 13 : 16, fontWeight: destructive ? "600" : "400" }}>
          {label}
        </Text>
      </View>
      {value !== undefined && (
        <Text
          testID={testID && !onPress ? testID : undefined}
          selectable={!onPress}
          numberOfLines={multiline ? undefined : 1}
          style={{
            flex: multiline ? undefined : 1,
            color: multiline ? colors.label : colors.secondaryLabel,
            fontSize: 16,
            lineHeight: multiline ? 22 : undefined,
            textAlign: multiline ? "left" : "right",
          }}>
          {value || "–"}
        </Text>
      )}
      {onPress && !destructive && (
        <View style={{ flex: value === undefined ? 1 : undefined, alignItems: "flex-end" }}>
          <SymbolView name={CHEVRON} tintColor={colors.tertiaryLabel} size={14} weight="semibold" />
        </View>
      )}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.fill : undefined })}>
      {body}
    </Pressable>
  );
}
