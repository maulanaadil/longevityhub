import { useLocalSearchParams } from "expo-router";

import { ScreeningDetail } from "@/screens/staff/screening-detail";

export default function ScreeningRoute() {
  const { screeningId } = useLocalSearchParams<{ screeningId: string }>();
  return <ScreeningDetail screeningId={screeningId} />;
}
