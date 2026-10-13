import { useLocalSearchParams } from "expo-router";

import { VerificationDetail } from "@/screens/staff/verification-detail";

export default function RegistrationRoute() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  return <VerificationDetail profileId={profileId} />;
}
