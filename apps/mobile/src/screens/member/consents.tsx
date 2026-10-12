import { Host, Switch } from "@expo/ui";
import type { ConsentType, RegistrationView } from "@repo/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { useRegistration, useSetRegistration } from "@/hooks/use-registration";
import { api } from "@/lib/api";
import { keys } from "@/lib/query";
import { brand, colors } from "@/theme/colors";

type ConsentText = { id: string; type: ConsentType; version: number; title: string; body: string; mandatory: boolean };

export function Consents() {
  const registration = useRegistration();
  const setRegistration = useSetRegistration();
  const texts = useQuery({
    queryKey: keys.consentTexts,
    queryFn: () => api.get<{ items: ConsentText[] }>("/v1/consent-texts").then((r) => r.items),
  });
  const [choices, setChoices] = useState<Record<string, boolean> | null>(null);

  const save = useMutation({
    mutationFn: (decisions: { consentTextId: string; decision: "SETUJU" | "TIDAK_SETUJU" }[]) =>
      api.post<RegistrationView>("/v1/me/registration/consents", { decisions }),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(view);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const v = registration.data;
  const error = registration.error ?? texts.error;
  if (!v || !texts.data) {
    if (error) return <ErrorState error={error} onRetry={() => (registration.refetch(), texts.refetch())} />;
    return <LoadingState />;
  }

  const current =
    choices ??
    Object.fromEntries(
      texts.data.map((t) => [t.id, v.consents.some((c) => c.consentTextId === t.id && c.decision === "SETUJU" && !c.withdrawnAt)]),
    );
  const mandatoryMissing = texts.data.some((t) => t.mandatory && !current[t.id]);
  const ordered = [...texts.data].sort((a, b) => Number(b.mandatory) - Number(a.mandatory));

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 140 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Persetujuan wajib diperlukan untuk melanjutkan pendaftaran. Persetujuan opsional boleh tidak Anda setujui.
      </Text>
      {ordered.map((t) => (
        <Card key={t.id}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <Text style={{ color: colors.label, fontSize: 16, fontWeight: "600", flex: 1 }}>{t.title}</Text>
            <Text style={{ color: t.mandatory ? brand.primary : colors.tertiaryLabel, fontSize: 13, fontWeight: "600" }}>
              {t.mandatory ? "Wajib" : "Opsional"}
            </Text>
          </View>
          <Text selectable style={{ color: colors.secondaryLabel, fontSize: 14, lineHeight: 20 }}>
            {t.body}
          </Text>
          <Host matchContents>
            <Switch
              testID={`consent-${t.type}`}
              label="Saya setuju"
              value={current[t.id] ?? false}
              onValueChange={(on) => {
                Haptics.selectionAsync();
                setChoices({ ...current, [t.id]: on });
              }}
            />
          </Host>
        </Card>
      ))}
      <InlineError error={save.error} />
      <Button
        testID="consents-save"
        label="Simpan persetujuan"
        loading={save.isPending}
        disabled={mandatoryMissing}
        onPress={() =>
          save.mutate(texts.data.map((t) => ({ consentTextId: t.id, decision: current[t.id] ? "SETUJU" : "TIDAK_SETUJU" })))
        }
      />
    </ScrollView>
  );
}
