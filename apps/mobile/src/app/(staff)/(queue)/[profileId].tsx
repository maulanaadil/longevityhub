import { useLocalSearchParams } from "expo-router";

import { ReviewDetail } from "@/screens/staff/review-detail";

export default function ReviewRoute() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  return <ReviewDetail profileId={profileId} />;
}
