import { useLocalSearchParams } from "expo-router";

import { CommunityEventDetail } from "@/screens/staff/community-event-detail";

export default function CommunityEventRoute() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return <CommunityEventDetail eventId={eventId} />;
}
