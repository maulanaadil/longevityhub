import {
  MEAL_TIMES,
  type ProgramContent,
  type ProgramStatus,
  type ProgramVersionView,
  type ProgramView,
} from "@repo/contracts";
import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { IconTile, ListSection, type Symbol } from "@/components/list";
import { exerciseIcon } from "@/lib/exercise-icon";
import { formatDateShort, formatDateTime, formatLocalDate } from "@/lib/format";
import { MEAL_TIME_LABEL } from "@/lib/labels";
import { brand, colors, type } from "@/theme/colors";

const amount = (value: number, unit: string) => `${value.toLocaleString("id-ID")} ${unit}`;

const ICON = {
  meal: { ios: "fork.knife", android: "restaurant", web: "restaurant" },
  nutrition: { ios: "pills", android: "medication", web: "medication" },
} satisfies Record<string, Symbol>;

function Item({ title, value, detail, icon }: { title: string; value: string; detail?: string | null; icon: Symbol }) {
  return (
    <View style={{ minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <IconTile icon={icon} size={32} />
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
            icon={exerciseIcon(e.name)}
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
      {meals.map(({ time, p }) => {
        const foods = p.foods ?? [];
        const water = p.waterLitres === undefined ? null : `${amount(p.waterLitres, "liter")} air`;
        if (!foods.length)
          return (
            <Item
              key={time}
              icon={ICON.meal}
              title={MEAL_TIME_LABEL[time]}
              value={p.amount === undefined ? (water ?? "") : amount(p.amount, p.unit ?? "")}
              detail={p.amount === undefined ? null : water}
            />
          );
        return (
          <Item
            key={time}
            icon={ICON.meal}
            title={MEAL_TIME_LABEL[time]}
            value={water ?? ""}
            detail={foods
              .map((f) => (f.amount === undefined ? f.name : `${f.name} ${amount(f.amount, f.unit ?? "")}`))
              .join(" · ")}
          />
        );
      })}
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

type Step = {
  key: string;
  title: string;
  detail?: string | null;
  quote?: string | null;
  at?: string | null;
  icon: Symbol;
  tint: string;
  tile: string;
};

const MARK = {
  order: { ios: "tray.and.arrow.down", android: "inbox", web: "inbox" },
  sent: { ios: "doc.text", android: "description", web: "description" },
  revise: { ios: "arrow.uturn.backward", android: "undo", web: "undo" },
  approve: { ios: "checkmark", android: "check", web: "check" },
  coach: { ios: "person.fill", android: "person", web: "person" },
  start: { ios: "flag.fill", android: "flag", web: "flag" },
} satisfies Record<string, Symbol>;

const NOW: Partial<Record<ProgramStatus, string>> = {
  MENUNGGU_PROGRAM: "Dokter sedang menyusun program",
  PERLU_REVISI: "Dokter sedang merevisi program",
  MENUNGGU_PERSETUJUAN: "Menunggu persetujuan Anda",
  PILIH_COACH: "Pilih Health Coach Anda",
  MENUNGGU_JADWAL: "Admin Hub menyiapkan jadwal mulai",
};

const memberSteps = (p: ProgramView): Step[] => {
  const neutral = { tint: brand.primary, tile: brand.primaryTint };
  const steps: Step[] = [{ key: "order", title: "Order program dibuat", at: p.orderedAt, icon: MARK.order, ...neutral }];
  for (const v of [...p.versions].reverse()) {
    steps.push({
      key: `v${v.version}`,
      title: `Versi ${v.version} dikirim dokter`,
      detail: v.author.name,
      at: v.createdAt,
      icon: MARK.sent,
      ...neutral,
    });
    if (v.decision?.decision === "DITOLAK")
      steps.push({
        key: `v${v.version}-revise`,
        title: "Anda minta revisi",
        quote: v.decision.reason,
        at: v.decision.decidedAt,
        icon: MARK.revise,
        tint: brand.warning,
        tile: brand.warningTint,
      });
    if (v.decision?.decision === "DISETUJUI")
      steps.push({
        key: `v${v.version}-approve`,
        title: `Anda menyetujui versi ${v.version}`,
        at: v.decision.decidedAt,
        icon: MARK.approve,
        tint: brand.success,
        tile: brand.successTint,
      });
  }
  if (p.coach && p.coachChosenAt)
    steps.push({ key: "coach", title: "Health Coach dipilih", detail: p.coach.name, at: p.coachChosenAt, icon: MARK.coach, ...neutral });
  if (p.status === "BERJALAN" && p.startDate)
    steps.push({
      key: "start",
      title: "Program dimulai",
      detail: `${formatLocalDate(p.startDate)} – ${formatLocalDate(p.endDate)}`,
      at: p.scheduledAt,
      icon: MARK.start,
      tint: brand.success,
      tile: brand.successTint,
    });
  return steps;
};

const MARKER = 28;

function Marker({ step }: { step: Step | null }) {
  if (!step)
    return (
      <View
        style={{
          width: MARKER,
          height: MARKER,
          borderRadius: MARKER / 2,
          borderWidth: 2,
          borderColor: brand.primary,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
        }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: brand.primary }} />
      </View>
    );
  return (
    <View
      style={{
        width: MARKER,
        height: MARKER,
        borderRadius: MARKER / 2,
        backgroundColor: step.tile,
        alignItems: "center",
        justifyContent: "center",
      }}>
      <SymbolView name={step.icon} tintColor={step.tint} size={14} weight="semibold" />
    </View>
  );
}

export function ProgramTimeline({ program }: { program: ProgramView }) {
  const steps = memberSteps(program);
  const now = NOW[program.status];
  const rows: (Step | { key: "now"; title: string })[] = now ? [...steps, { key: "now", title: now }] : steps;
  return (
    <View testID="program-timeline" style={{ gap: 10 }}>
      <Text style={type.section}>Riwayat program</Text>
      <View style={{ backgroundColor: colors.surface, borderRadius: 20, borderCurve: "continuous", padding: 16 }}>
        {rows.map((row, i) => {
          const step = "icon" in row ? row : null;
          const last = i === rows.length - 1;
          const when = step?.at ? formatDateTime(step.at) : null;
          return (
            <View
              key={row.key}
              accessible
              accessibilityLabel={[step ? row.title : `Sekarang: ${row.title}`, step?.detail, step?.quote && `Alasan: ${step.quote}`, when]
                .filter(Boolean)
                .join(". ")}
              style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ alignItems: "center" }}>
                <Marker step={step} />
                {!last && <View style={{ flex: 1, width: 2, minHeight: 12, marginVertical: 4, backgroundColor: colors.border }} />}
              </View>
              <View style={{ flex: 1, gap: 2, paddingTop: 4, paddingBottom: last ? 0 : 16 }}>
                <Text style={{ color: step ? colors.label : brand.primary, fontSize: 15, fontWeight: "600", lineHeight: 20 }}>
                  {row.title}
                </Text>
                {step?.detail ? <Text style={{ color: colors.secondaryLabel, fontSize: 14, lineHeight: 19 }}>{step.detail}</Text> : null}
                {step?.quote ? (
                  <View
                    style={{
                      marginTop: 6,
                      borderRadius: 12,
                      borderCurve: "continuous",
                      backgroundColor: colors.background,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    }}>
                    <Text selectable style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>{`“${step.quote}”`}</Text>
                  </View>
                ) : null}
                {when ? (
                  <Text style={{ color: colors.tertiaryLabel, fontSize: 13, lineHeight: 18, marginTop: 2, fontVariant: ["tabular-nums"] }}>
                    {when}
                  </Text>
                ) : !step ? (
                  <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>Sekarang</Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
