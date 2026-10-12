import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text } from "react-native";

import { Button } from "@/components/button";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useReviewCache, type StaffView } from "@/hooks/use-review";
import { api } from "@/lib/api";
import { colors } from "@/theme/colors";

export function RejectSheet({ profileId }: { profileId: string }) {
  const [reason, setReason] = useState("");
  const cache = useReviewCache();
  const reject = useMutation({
    mutationFn: () => api.post<StaffView>(`/v1/registrations/${profileId}/reject`, { reason }),
    onSuccess: (view) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      cache(view);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  return (
    <ScrollView keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 20, gap: 16 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Akun member akan dinonaktifkan. Gunakan hanya untuk data palsu, akun duplikat, atau pendaftaran di luar cakupan.
      </Text>
      <TextField testID="reject-reason" label="Alasan penolakan" value={reason} onChangeText={setReason} multiline />
      <InlineError error={reject.error} />
      <Button testID="reject-confirm" label="Tolak pendaftaran" variant="destructive" loading={reject.isPending} disabled={reason.trim().length < 5} onPress={() => reject.mutate()} />
    </ScrollView>
  );
}
