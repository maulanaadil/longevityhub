import { useLocalSearchParams } from "expo-router";

import { PaymentDetail } from "@/screens/staff/payment-detail";

export default function InvoiceRoute() {
  const { invoiceId } = useLocalSearchParams<{ invoiceId: string }>();
  return <PaymentDetail invoiceId={invoiceId} />;
}
