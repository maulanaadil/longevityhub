import { useLocalSearchParams } from "expo-router";

import { PackageDetail } from "@/screens/member/package-detail";

export default function PackageRoute() {
  const { packageId } = useLocalSearchParams<{ packageId: string }>();
  return <PackageDetail packageId={packageId} />;
}
