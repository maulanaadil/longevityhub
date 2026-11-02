import { useLocalSearchParams } from "expo-router";

import { ProgramBuilder } from "@/screens/staff/program-builder";

export default function ProgramBuilderRoute() {
  const { programId } = useLocalSearchParams<{ programId: string }>();
  return <ProgramBuilder programId={programId} />;
}
