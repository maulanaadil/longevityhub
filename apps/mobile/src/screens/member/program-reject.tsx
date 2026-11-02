import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text } from "react-native";

import { Button } from "@/components/button";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useMemberProgramCache } from "@/hooks/program/use-program";
import { colors, type } from "@/theme/colors";
import { api } from "@/services";

const MIN = 10;

export function ProgramRejectSheet() {
  const [reason, setReason] = useState("");
  const cache = useMemberProgramCache();
  const length = reason.trim().length;
  const reject = useMutation({
    mutationFn: () => api.member.v1.program.decide({ decision: "DITOLAK", reason: reason.trim() }),
    onSuccess: (profile) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      cache(profile);
      router.dismissTo("/home");
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  return (
    <ScrollView
      testID="program-reject-sheet"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 24, paddingTop: 32, gap: 24 }}>
      <Text accessibilityRole="header" style={[type.title, { fontSize: 26, lineHeight: 32 }]}>
        Apa yang belum sesuai?
      </Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Dokter membaca alasan Anda lalu mengirim versi baru untuk ditinjau lagi.
      </Text>
      <TextField
        testID="program-reject-reason"
        label="Alasan"
        placeholder="Contoh: lutut saya sakit saat naik turun tangga"
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={1000}
        hint={length < MIN ? `Tulis minimal ${MIN} karakter (${length}/${MIN}).` : undefined}
      />
      <InlineError error={reject.error} />
      <Button
        testID="program-reject-confirm"
        label="Kirim ke dokter"
        loading={reject.isPending}
        disabled={length < MIN}
        onPress={() => reject.mutate()}
      />
    </ScrollView>
  );
}
