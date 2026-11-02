import { useLocalSearchParams } from "expo-router";

import { ProgramDetail } from "@/screens/staff/program-detail";

export default function ProgramRoute() {
  const { programId } = useLocalSearchParams<{ programId: string }>();
  return <ProgramDetail programId={programId} />;
}
