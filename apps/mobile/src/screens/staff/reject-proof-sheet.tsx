import type { StaffInvoiceView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text } from "react-native";

import { Button } from "@/components/button";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { usePaymentCache } from "@/hooks/use-payments";
import { api } from "@/lib/api";
import { colors, type } from "@/theme/colors";

export function RejectProofSheet({ invoiceId }: { invoiceId: string }) {
  const [reason, setReason] = useState("");
  const cache = usePaymentCache();
  const reject = useMutation({
    mutationFn: () => api.post<StaffInvoiceView>(`/v1/invoices/${invoiceId}/reject-proof`, { reason: reason.trim() }),
    onSuccess: (view) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      cache(view);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 24, paddingTop: 32, gap: 24 }}>
      <Text accessibilityRole="header" style={[type.title, { fontSize: 26, lineHeight: 32 }]}>
        Tolak bukti pembayaran
      </Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Tagihan kembali menunggu pembayaran dan member diminta mengunggah ulang bukti. Alasan akan ditampilkan kepada
        member.
      </Text>
      <TextField
        testID="reject-proof-reason"
        label="Alasan penolakan"
        placeholder="Contoh: nominal tidak sesuai total tagihan"
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={500}
      />
      <InlineError error={reject.error} />
      <Button
        testID="reject-proof-confirm"
        label="Tolak bukti"
        variant="destructive"
        loading={reject.isPending}
        disabled={reason.trim().length < 5}
        onPress={() => reject.mutate()}
      />
    </ScrollView>
  );
}
