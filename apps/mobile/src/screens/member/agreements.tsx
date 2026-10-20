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

/** One document per page and statements ticked in order, so the member reads each one before agreeing. */
export function AgreementsForm() {
  const setRegistration = useSetRegistration();
  const [page, setPage] = useState(0);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState("");

  const doc = DOCUMENTS[page]!;
  const last = page === DOCUMENTS.length - 1;
  const canContinue = !doc.required || isComplete(doc, ticked);

  const toggle = (index: number) =>
    setTicked((current) => {
      const next = new Set(current);
      const code = doc.items[index]!.code;
      if (next.has(code)) doc.items.slice(index).forEach((i) => next.delete(i.code));
      else next.add(code);
      return next;
    });

  const submit = useMutation({
    mutationFn: () => {
      const body: SubmitAgreementsRequest = {
        decisions: DOCUMENTS.map((d) => {
          const accepted = isComplete(d, ticked);
          return {
            type: d.type,
            version: d.version,
            accepted,
            items: accepted ? d.items.map((i) => i.code) : [],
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

  const next = () => {
    Haptics.selectionAsync();
    if (last) submit.mutate();
    else setPage(page + 1);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => (page ? setPage(page - 1) : router.back())} progress={(page + 1) / DOCUMENTS.length} />
      <ScreenScroll key={doc.type} testID="agreements-form" hasTopBar>
        <Title subtitle={`Dokumen ${page + 1} dari ${DOCUMENTS.length}${doc.required ? "" : " · opsional"}`}>{doc.title}</Title>
        {doc.intro && <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>{doc.intro}</Text>}
        {doc.sections?.map((s) => <Points key={s.title} title={s.title} points={s.points} />)}

        <View style={{ gap: 12 }}>
          <SectionLabel>Centang satu per satu</SectionLabel>
          {doc.items.map((item, i) => (
            <OptionRow
              key={item.code}
              testID={`agreement-${item.code}`}
              label={item.text}
              selected={ticked.has(item.code)}
              disabled={i > 0 && !ticked.has(doc.items[i - 1]!.code)}
              onPress={() => toggle(i)}
            />
          ))}
        </View>

        {last && (
          <TextField
            testID="agreement-notes"
            label="Pertanyaan atau catatan (opsional)"
            placeholder="Tulis pertanyaan untuk petugas Hub"
            multiline
            maxLength={1000}
            value={notes}
            onChangeText={setNotes}
          />
        )}
        <InlineError error={submit.error} />
        <Button
          testID={last ? "agreements-submit" : "agreements-next"}
          label={last ? "Setujui dan kirim" : "Lanjut"}
          loading={submit.isPending}
          disabled={!canContinue}
          onPress={next}
        />
        {!canContinue && (
          <Text style={{ color: colors.secondaryLabel, fontSize: 13, textAlign: "center" }}>
            Baca dan centang setiap pernyataan secara berurutan untuk melanjutkan.
          </Text>
        )}
      </ScreenScroll>
    </View>
  );
}
