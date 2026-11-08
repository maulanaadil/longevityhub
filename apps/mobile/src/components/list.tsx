import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Children, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { brand, colors, type } from "@/theme/colors";

export type Symbol = SymbolViewProps["name"];

export const CHEVRON: Symbol = { ios: "chevron.right", android: "chevron_right", web: "chevron_right" };

export function ListSection({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <View style={{ gap: 10 }}>
      {title && <Text style={type.section}>{title}</Text>}
      <View style={{ backgroundColor: colors.surface, borderRadius: 20, borderCurve: "continuous", overflow: "hidden" }}>
        {rows.map((row, i) => (
          <View key={i}>
            {i > 0 && <View style={{ height: 1, marginLeft: 16, backgroundColor: colors.hairline }} />}
            {row}
          </View>
        ))}
      </View>
      {footer && <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18, marginLeft: 4 }}>{footer}</Text>}
    </View>
  );
}

export function IconTile({ icon, tint = brand.primary, size = 36 }: { icon: Symbol; tint?: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        borderCurve: "continuous",
        backgroundColor: colors.background,
        alignItems: "center",
        justifyContent: "center",
      }}>
      <SymbolView name={icon} tintColor={tint} size={size * 0.52} />
    </View>
  );
}

type RowProps = {
  label: string;
  value?: string | null;
  subtitle?: string | null;
  icon?: Symbol;
  iconTint?: string;
  onPress?: () => void;
  destructive?: boolean;
  multiline?: boolean;
  testID?: string;
};

export function ListRow({ label, value, subtitle, icon, iconTint, onPress, destructive, multiline, testID }: RowProps) {
  const tint = destructive ? brand.danger : colors.label;
  const body = (
    <View
      style={{
        minHeight: 54,
        paddingHorizontal: 16,
        paddingVertical: 12,
        flexDirection: multiline ? "column" : "row",
        alignItems: multiline ? "flex-start" : "center",
        gap: multiline ? 4 : 12,
      }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexShrink: subtitle ? 1 : 0, flexGrow: subtitle ? 1 : 0 }}>
        {icon && <IconTile icon={icon} tint={destructive ? brand.danger : (iconTint ?? brand.primary)} />}
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Text
            style={{
              color: multiline ? colors.secondaryLabel : tint,
              fontSize: multiline ? 13 : 16,
              fontWeight: destructive || subtitle ? "600" : "400",
            }}>
            {label}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={{ color: colors.secondaryLabel, fontSize: 15 }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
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
        <View style={{ flex: value === undefined && !subtitle ? 1 : undefined, alignItems: "flex-end" }}>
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
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.hairline : undefined })}>
      {body}
    </Pressable>
  );
}
