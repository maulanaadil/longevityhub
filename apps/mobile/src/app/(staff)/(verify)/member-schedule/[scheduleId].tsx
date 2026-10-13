import { useLocalSearchParams } from "expo-router";

import { ScheduleDetail } from "@/screens/staff/schedule-detail";

export default function MemberScheduleRoute() {
  const { scheduleId } = useLocalSearchParams<{ scheduleId: string }>();
  return <ScheduleDetail scheduleId={scheduleId} newSchedulePath="/member-new-schedule" />;
}
