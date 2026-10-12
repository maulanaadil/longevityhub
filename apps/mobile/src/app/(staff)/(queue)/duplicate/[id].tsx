import { useLocalSearchParams } from "expo-router";

import { DuplicateSheet } from "@/screens/staff/duplicate-sheet";

export default function DuplicateRoute() {
  const { id, profileId } = useLocalSearchParams<{ id: string; profileId: string }>();
  return <DuplicateSheet candidateId={id} profileId={profileId} />;
}
