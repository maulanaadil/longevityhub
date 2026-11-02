import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle, environment, tint } from "@expo/ui/swift-ui/modifiers";
import type { ScheduleView } from "@repo/contracts";
import { useState } from "react";
import { Text, View } from "react-native";

import { Card } from "@/components/card";
import { PressableScale } from "@/components/pressable-scale";
import { useMySchedules } from "@/hooks/schedules/use-my-schedules";
import { formatScheduleLong, formatScheduleShort } from "@/lib/format";
import { SCHEDULE_TYPE_LABEL } from "@/lib/labels";
import { brand, colors } from "@/theme/colors";

export function ScheduleLines({
  schedules,
  onPress,
}: {
  schedules: ScheduleView[];
  onPress?: (schedule: ScheduleView) => void;
}) {
  return (
    <View>
      {schedules.map((schedule, i) => {
        const style = { gap: 4, paddingTop: i ? 14 : 0, marginTop: i ? 14 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: colors.separator };
        const body = (
          <>
            <Text style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>{SCHEDULE_TYPE_LABEL[schedule.type]}</Text>
            <Text style={{ color: colors.label, fontSize: 15 }}>{formatScheduleShort(schedule.startsAt)}</Text>
            <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>{`${schedule.location} · ${schedule.officer.name}`}</Text>
          </>
        );
        return onPress ? (
          <PressableScale
            key={schedule.scheduleId}
            testID={`schedule-line-${schedule.scheduleId}`}
            accessibilityRole="button"
            accessibilityLabel={SCHEDULE_TYPE_LABEL[schedule.type]}
            onPress={() => onPress(schedule)}
            style={style}>
            {body}
          </PressableScale>
        ) : (
          <View key={schedule.scheduleId} testID={`schedule-line-${schedule.scheduleId}`} style={style}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

export function MySchedulesCard() {
  const schedules = useMySchedules();
  const upcoming = schedules.data?.filter((s) => s.status === "TERJADWAL").slice(0, 3);
  if (!upcoming) return null;
  return (
    <Card title="Jadwal Anda" testID="my-schedules-card">
      {upcoming.length ? (
        <ScheduleLines schedules={upcoming} />
      ) : (
        <Text testID="my-schedules-empty" style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          Admin Hub atau Health Coach akan menghubungi Anda untuk menjadwalkan baseline.
        </Text>
      )}
    </Card>
  );
}

export function ScheduleDatePicker({ value, onChange, testID }: { value: Date; onChange: (date: Date) => void; testID?: string }) {
  const [now] = useState(() => new Date());
  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          minHeight: 60,
          borderRadius: 16,
          borderCurve: "continuous",
          borderWidth: 1.5,
          borderColor: brand.primary,
          backgroundColor: brand.primaryTint,
          paddingHorizontal: 20,
          justifyContent: "center",
        }}>
        <Text testID={testID ? `${testID}-value` : undefined} style={{ color: colors.label, fontSize: 17 }}>
          {formatScheduleLong(value)}
        </Text>
      </View>
      <Host matchContents={{ vertical: true }} style={{ alignSelf: "stretch" }}>
        <DatePicker
          testID={testID}
          selection={value}
          range={{ start: now }}
          displayedComponents={["date", "hourAndMinute"]}
          onDateChange={onChange}
          modifiers={[datePickerStyle("graphical"), environment("locale", "id_ID"), tint(brand.primary)]}
        />
      </Host>
    </View>
  );
}
