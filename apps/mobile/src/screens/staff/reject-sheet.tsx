import type { ProfileView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text } from "react-native";

import { Button } from "@/components/button";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useVerificationCache } from "@/hooks/use-verification";
import { api } from "@/lib/api";
import { colors, type } from "@/theme/colors";

export function RejectSheet({ profileId }: { profileId: string }) {
  const [reason, setReason] = useState("");
  const cache = useVerificationCache();
  const reject = useMutation({
    mutationFn: () => api.post<ProfileView>(`/v1/registrations/${profileId}/reject`, { reason: reason.trim() }),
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
        Tolak pendaftaran
      </Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Gunakan hanya untuk data palsu, akun ganda, atau pendaftaran di luar cakupan Hub. Alasan akan ditampilkan kepada
        Calon Member.
      </Text>
      <TextField
        testID="reject-reason"
        label="Alasan penolakan"
        placeholder="Minimal 5 karakter"
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={500}
      />
      <InlineError error={reject.error} />
      <Button
        testID="reject-confirm"
        label="Tolak pendaftaran"
        variant="destructive"
        loading={reject.isPending}
        disabled={reason.trim().length < 5}
        onPress={() => reject.mutate()}
      />
    </ScrollView>
  );
}
