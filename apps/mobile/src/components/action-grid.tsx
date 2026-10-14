import type { Href } from "expo-router";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import type { Symbol } from "@/components/list";
import { PressableScale } from "@/components/pressable-scale";
import { brand, colors } from "@/theme/colors";

export type QuickAction = { key: string; label: string; icon: Symbol; href: Href };

const COLUMNS = 4;

export function ActionGrid({ actions }: { actions: QuickAction[] }) {
  const rows = Array.from({ length: Math.ceil(actions.length / COLUMNS) }, (_, i) =>
    actions.slice(i * COLUMNS, i * COLUMNS + COLUMNS),
  );
  return (
    <View style={{ gap: 18 }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row" }}>
          {row.map((action) => (
            <PressableScale
              key={action.key}
              testID={`action-${action.key}`}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              onPress={() => router.push(action.href)}
              containerStyle={{ width: `${100 / COLUMNS}%` }}
              style={{ alignItems: "center", gap: 8 }}>
              <View
                style={{
                  width: 62,
                  height: 62,
                  borderRadius: 20,
                  borderCurve: "continuous",
                  backgroundColor: brand.primaryTint,
                  alignItems: "center",
                  justifyContent: "center",
                }}>
                <SymbolView name={action.icon} tintColor={brand.primary} size={26} />
              </View>
              <Text numberOfLines={2} style={{ color: colors.label, fontSize: 13, lineHeight: 16, textAlign: "center" }}>
                {action.label}
              </Text>
            </PressableScale>
          ))}
        </View>
      ))}
    </View>
  );
}
