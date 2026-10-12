import { useLocalSearchParams } from "expo-router";

import { RequestFixesSheet } from "@/screens/staff/request-fixes-sheet";

export default function FixesRoute() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  return <RequestFixesSheet profileId={profileId} />;
}
