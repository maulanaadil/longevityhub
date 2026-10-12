import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text } from "react-native";

import { Button } from "@/components/button";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { api } from "@/lib/api";
import { keys } from "@/lib/query";
import { useRole } from "@/lib/session";
import { colors } from "@/theme/colors";

export function DuplicateSheet({ candidateId, profileId }: { candidateId: string; profileId: string }) {
  const [reason, setReason] = useState("");
  const { isHubLead } = useRole();
  const client = useQueryClient();
  const resolve = useMutation({
    mutationFn: (resolution: "BUKAN_DUPLIKAT" | "GUNAKAN_PROFIL_LAMA") =>
      api.post(`/v1/duplicate-candidates/${candidateId}/resolve`, { resolution, reason }),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      client.invalidateQueries({ queryKey: keys.review(profileId) });
      client.invalidateQueries({ queryKey: keys.queue });
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  if (!isHubLead) {
    return (
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          Calon duplikat hanya dapat diputuskan oleh Hub Lead. Hubungi Hub Lead untuk melanjutkan peninjauan.
        </Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 20, gap: 16 }}>
      <TextField label="Alasan keputusan" value={reason} onChangeText={setReason} multiline />
      <InlineError error={resolve.error} />
      <Button label="Bukan duplikat" disabled={reason.trim().length < 5} loading={resolve.isPending} onPress={() => resolve.mutate("BUKAN_DUPLIKAT")} />
      <Button
        label="Orang yang sama — gunakan profil lama"
        variant="destructive"
        disabled={reason.trim().length < 5 || resolve.isPending}
        onPress={() => resolve.mutate("GUNAKAN_PROFIL_LAMA")}
      />
    </ScrollView>
  );
}
