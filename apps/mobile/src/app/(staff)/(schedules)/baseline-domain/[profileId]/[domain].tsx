import type { BaselineDomain } from "@repo/contracts";
import { useLocalSearchParams } from "expo-router";

import { BaselineSheet } from "@/screens/staff/baseline-sheet";

export default function BaselineDomainRoute() {
  const { profileId, domain } = useLocalSearchParams<{ profileId: string; domain: BaselineDomain }>();
  return <BaselineSheet profileId={profileId} domain={domain} />;
}
