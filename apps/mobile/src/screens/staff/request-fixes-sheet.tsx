import type { RegistrationSection } from "@repo/contracts";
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

const SECTIONS: { key: RegistrationSection; label: string }[] = [
  { key: "identity", label: "Data diri & identitas" },
  { key: "contact", label: "Kontak" },
  { key: "address", label: "Alamat" },
  { key: "emergency-contacts", label: "Kontak darurat" },
  { key: "documents", label: "Dokumen identitas" },
  { key: "consents", label: "Persetujuan" },
];

export function RequestFixesSheet({ profileId }: { profileId: string }) {
  const [notes, setNotes] = useState<Partial<Record<RegistrationSection, string>>>({});
  const cache = useReviewCache();
  const filled = Object.fromEntries(Object.entries(notes).filter(([, n]) => n && n.trim().length >= 3));

  const send = useMutation({
    mutationFn: () => api.post<StaffView>(`/v1/registrations/${profileId}/request-fixes`, { notes: filled }),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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
      contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Tulis catatan hanya pada bagian yang perlu diperbaiki. Member hanya dapat mengubah bagian yang Anda tandai.
      </Text>
      {SECTIONS.map((s) => (
        <TextField
          key={s.key}
          testID={`fix-${s.key}`}
          label={s.label}
          placeholder="Tidak perlu perbaikan"
          value={notes[s.key] ?? ""}
          onChangeText={(t) => setNotes({ ...notes, [s.key]: t })}
          multiline
        />
      ))}
      <InlineError error={send.error} />
      <Button
        testID="fixes-send"
        label="Kirim permintaan perbaikan"
        loading={send.isPending}
        disabled={Object.keys(filled).length === 0}
        onPress={() => send.mutate()}
      />
    </ScrollView>
  );
}
