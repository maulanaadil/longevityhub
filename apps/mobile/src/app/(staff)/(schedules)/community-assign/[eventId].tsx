import { useLocalSearchParams } from "expo-router";

import { CommunityAssignSheet } from "@/screens/staff/community-assign-sheet";

export default function CommunityAssignRoute() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return <CommunityAssignSheet eventId={eventId} />;
}
