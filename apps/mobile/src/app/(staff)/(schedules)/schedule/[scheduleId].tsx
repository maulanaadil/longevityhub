import { useLocalSearchParams } from "expo-router";

import { ScheduleDetail } from "@/screens/staff/schedule-detail";

export default function ScheduleRoute() {
  const { scheduleId } = useLocalSearchParams<{ scheduleId: string }>();
  return <ScheduleDetail scheduleId={scheduleId} newSchedulePath="/new-schedule" />;
}
