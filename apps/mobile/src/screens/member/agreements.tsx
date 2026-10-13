import {
  AGREEMENT_DOCUMENTS,
  AgreementType,
  type AgreementDocument,
  type ProfileView,
  type SubmitAgreementsRequest,
} from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card, SectionLabel } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { OptionRow } from "@/components/option-row";
import { ScreenScroll } from "@/components/screen";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useSetRegistration } from "@/hooks/use-registration";
import { api } from "@/lib/api";
import { colors } from "@/theme/colors";

const DOCUMENTS = AgreementType.options.map((type) => AGREEMENT_DOCUMENTS[type]);

const isComplete = (doc: AgreementDocument, ticked: Set<string>) => doc.items.every((i) => ticked.has(i.code));

function Points({ title, points }: { title: string; points: string[] }) {
  return (
    <Card title={title}>
      <View style={{ gap: 10 }}>
        {points.map((p) => (
          <View key={p} style={{ flexDirection: "row", gap: 10 }}>
            <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>•</Text>
            <Text selectable style={{ flex: 1, color: colors.label, fontSize: 15, lineHeight: 21 }}>
              {p}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function AgreementsForm() {
  const setRegistration = useSetRegistration();
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState("");

  const toggle = (code: string) =>
    setTicked((current) => {
      const next = new Set(current);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });

  const requiredDone = DOCUMENTS.every((doc) => !doc.required || isComplete(doc, ticked));

  const submit = useMutation({
    mutationFn: () => {
      const body: SubmitAgreementsRequest = {
        decisions: DOCUMENTS.map((doc) => {
          const accepted = isComplete(doc, ticked);
          return {
            type: doc.type,
            version: doc.version,
            accepted,
            items: accepted ? doc.items.map((i) => i.code) : [],
          };
        }),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };
      return api.post<ProfileView>("/v1/me/agreements", body);
    },
    onSuccess: (profile) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(profile);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll testID="agreements-form" hasTopBar>
        <Title subtitle="Baca dengan tenang dan tanyakan kepada petugas Hub bila ada yang belum jelas.">
          Ketentuan & persetujuan
        </Title>

        {DOCUMENTS.map((doc) => (
          <View key={doc.type} style={{ gap: 14 }}>
            <SectionLabel>{doc.required ? doc.title : `${doc.title} (opsional)`}</SectionLabel>
            {doc.intro && (
              <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>{doc.intro}</Text>
            )}
            {doc.sections?.map((s) => <Points key={s.title} title={s.title} points={s.points} />)}
            <View style={{ gap: 12 }}>
              {doc.items.map((item) => (
                <OptionRow
                  key={item.code}
                  testID={`agreement-${item.code}`}
                  label={item.text}
                  selected={ticked.has(item.code)}
                  onPress={() => toggle(item.code)}
                />
              ))}
            </View>
          </View>
        ))}

        <TextField
          testID="agreement-notes"
          label="Pertanyaan atau catatan (opsional)"
          placeholder="Tulis pertanyaan untuk petugas Hub"
          multiline
          maxLength={1000}
          value={notes}
          onChangeText={setNotes}
        />
        <InlineError error={submit.error} />
        <Button
          testID="agreements-submit"
          label="Setujui dan kirim"
          loading={submit.isPending}
          disabled={!requiredDone}
          onPress={() => submit.mutate()}
        />
        {!requiredDone && (
          <Text style={{ color: colors.secondaryLabel, fontSize: 13, textAlign: "center" }}>
            Centang semua pernyataan pada dokumen wajib untuk melanjutkan.
          </Text>
        )}
      </ScreenScroll>
    </View>
  );
}
