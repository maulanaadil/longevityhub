import { useLocalSearchParams } from "expo-router";

import { ImplementationSheet } from "@/screens/staff/implementation-sheet";

export default function ImplementationRoute() {
  const { programId } = useLocalSearchParams<{ programId: string }>();
  return <ImplementationSheet programId={programId} />;
}
