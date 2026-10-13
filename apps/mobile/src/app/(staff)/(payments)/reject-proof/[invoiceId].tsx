import { useLocalSearchParams } from "expo-router";

import { RejectProofSheet } from "@/screens/staff/reject-proof-sheet";

export default function RejectProofRoute() {
  const { invoiceId } = useLocalSearchParams<{ invoiceId: string }>();
  return <RejectProofSheet invoiceId={invoiceId} />;
}
