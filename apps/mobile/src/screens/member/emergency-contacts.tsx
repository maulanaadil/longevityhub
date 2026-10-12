import type { RegistrationView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useRegistration, useSetRegistration } from "@/hooks/use-registration";
import { api } from "@/lib/api";
import { colors } from "@/theme/colors";

const EMPTY = { name: "", relationship: "", phone: "", sharedContactReason: "" };

export function EmergencyContacts() {
  const registration = useRegistration();
  const setRegistration = useSetRegistration();
  const [draft, setDraft] = useState(EMPTY);

  const add = useMutation({
    mutationFn: () =>
      api.post<RegistrationView>("/v1/me/registration/emergency-contacts", {
        name: draft.name,
        relationship: draft.relationship,
        phone: draft.phone,
        ...(draft.sharedContactReason.trim() ? { sharedContactReason: draft.sharedContactReason } : {}),
      }),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(view);
      setDraft(EMPTY);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del<RegistrationView>(`/v1/me/registration/emergency-contacts/${id}`),
    onSuccess: setRegistration,
  });

  const v = registration.data;
  if (!v) {
    if (registration.error) return <ErrorState error={registration.error} onRetry={() => registration.refetch()} />;
    return <LoadingState />;
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 140 }}>
      {v.emergencyContacts.length > 0 && (
        <Card title="Kontak tersimpan">
          {v.emergencyContacts.map((c) => (
            <View key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text selectable style={{ color: colors.label, fontSize: 16, fontWeight: "500" }}>
                  {c.name}
                </Text>
                <Text selectable style={{ color: colors.secondaryLabel, fontSize: 14 }}>
                  {c.relationship} · {c.phone}
                </Text>
              </View>
              <Button label="Hapus" variant="secondary" loading={remove.isPending && remove.variables === c.id} onPress={() => remove.mutate(c.id)} />
            </View>
          ))}
        </Card>
      )}
      <Card title="Tambah kontak darurat" footer="Kontak darurat akan dihubungi petugas sebelum keanggotaan aktif.">
        <TextField testID="ec-name" label="Nama" autoCapitalize="words" value={draft.name} onChangeText={(t) => setDraft({ ...draft, name: t })} />
        <TextField
          testID="ec-relationship"
          label="Hubungan"
          placeholder="Suami, istri, anak, saudara…"
          value={draft.relationship}
          onChangeText={(t) => setDraft({ ...draft, relationship: t })}
        />
        <TextField testID="ec-phone" label="Nomor telepon" keyboardType="phone-pad" value={draft.phone} onChangeText={(t) => setDraft({ ...draft, phone: t })} />
        <TextField
          testID="ec-shared-reason"
          label="Alasan jika nomor dipakai bersama (opsional)"
          placeholder="Contoh: telepon keluarga"
          value={draft.sharedContactReason}
          onChangeText={(t) => setDraft({ ...draft, sharedContactReason: t })}
        />
        <InlineError error={add.error} />
        <Button
          testID="ec-add"
          label="Tambah kontak"
          loading={add.isPending}
          disabled={!draft.name || !draft.relationship || !draft.phone}
          onPress={() => add.mutate()}
        />
      </Card>
    </ScrollView>
  );
}
