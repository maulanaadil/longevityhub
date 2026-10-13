import { useLocalSearchParams } from "expo-router";

import { RejectSheet } from "@/screens/staff/reject-sheet";

export default function RejectRoute() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  return <RejectSheet profileId={profileId} />;
}
