import { useLocalSearchParams } from "expo-router";

import { StaffBaseline } from "@/screens/staff/baseline";

export default function StaffBaselineRoute() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  return <StaffBaseline profileId={profileId} />;
}
