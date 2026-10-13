import { useLocalSearchParams } from "expo-router";

import { CoachSheet } from "@/screens/staff/coach-sheet";

export default function CoachRoute() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  return <CoachSheet profileId={profileId} />;
}
