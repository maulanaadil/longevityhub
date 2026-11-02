import { MEAL_TIMES, type ProgramContent, type ProgramVersionView } from "@repo/contracts";
import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { ListSection, type Symbol } from "@/components/list";
import { formatDateShort } from "@/lib/format";
import { MEAL_TIME_LABEL } from "@/lib/labels";
import { brand, colors } from "@/theme/colors";

const amount = (value: number, unit: string) => `${value.toLocaleString("id-ID")} ${unit}`;

const ICON = {
  exercise: { ios: "figure.walk", android: "directions_walk", web: "directions_walk" },
  meal: { ios: "fork.knife", android: "restaurant", web: "restaurant" },
  nutrition: { ios: "pills", android: "medication", web: "medication" },
} satisfies Record<string, Symbol>;

function Item({ title, value, detail, icon }: { title: string; value: string; detail?: string | null; icon: Symbol }) {
  return (
    <View style={{ minHeight: 54, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row", gap: 12 }}>
      <SymbolView name={icon} tintColor={brand.primary} size={20} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          <Text style={{ color: colors.label, fontSize: 16, fontWeight: "500", flexShrink: 1 }}>{title}</Text>
          <Text style={{ color: colors.label, fontSize: 16, fontVariant: ["tabular-nums"], textAlign: "right" }}>{value}</Text>
        </View>
        {detail ? <Text style={{ color: colors.secondaryLabel, fontSize: 14, lineHeight: 19 }}>{detail}</Text> : null}
      </View>
    </View>
  );
}

/** The program laid out like the Paspor Sehat baseline: Exercise, Pola Makan, Nutrisi Khusus. */
export function ProgramContentView({ content }: { content: ProgramContent }) {
  return (
    <>
      <ListSection title={`Latihan · ${content.exercises.length}`}>
        {content.exercises.map((e, i) => (
          <Item
            key={i}
            icon={ICON.exercise}
            title={e.name}
            value={amount(e.amount, e.unit)}
            detail={[e.frequency, e.notes].filter(Boolean).join(" · ")}
          />
        ))}
      </ListSection>
      <MealPattern pattern={content.mealPattern} />
      {content.nutrition.length > 0 && (
        <ListSection title="Nutrisi khusus">
          {content.nutrition.map((n, i) => (
            <Item key={i} icon={ICON.nutrition} title={n.name} value={amount(n.amount, n.unit)} detail={n.timing} />
          ))}
        </ListSection>
      )}
      {content.notes ? (
        <ListSection title="Catatan dokter">
          <Text selectable style={{ color: colors.label, fontSize: 16, lineHeight: 22, padding: 16 }}>
            {content.notes}
          </Text>
        </ListSection>
      ) : null}
    </>
  );
}

function MealPattern({ pattern }: { pattern: ProgramContent["mealPattern"] }) {
  const meals = MEAL_TIMES.flatMap((time) => {
    const p = pattern.portions[time];
    return p ? [{ time, p }] : [];
  });
  if (meals.length === 0 && !pattern.notes) return null;
  if (meals.length === 0)
    return (
      <ListSection title="Pola makan">
        <Text selectable style={{ color: colors.label, fontSize: 16, lineHeight: 22, padding: 16 }}>
          {pattern.notes}
        </Text>
      </ListSection>
    );
  return (
    <ListSection title="Pola makan" footer={pattern.notes}>
      {meals.map(({ time, p }) => (
        <Item key={time} icon={ICON.meal} title={MEAL_TIME_LABEL[time]} value={amount(p.amount, p.unit)} />
      ))}
    </ListSection>
  );
}

export function VersionCaption({ version }: { version: ProgramVersionView }) {
  return (
    <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>
      {`Versi ${version.version} · ${version.author.name} · ${formatDateShort(version.createdAt)}`}
    </Text>
  );
}
