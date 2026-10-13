import { useLocalSearchParams } from "expo-router";

import { parseScheduleType, ScheduleForm } from "@/screens/staff/schedule-form";

export default function MemberNewScheduleRoute() {
  const { profileId, fullName, type } = useLocalSearchParams<{ profileId: string; fullName?: string; type?: string }>();
  return <ScheduleForm profileId={profileId} fullName={fullName} initialType={parseScheduleType(type)} />;
}
