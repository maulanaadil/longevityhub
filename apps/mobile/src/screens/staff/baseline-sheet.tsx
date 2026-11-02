import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle, environment, tint } from "@expo/ui/swift-ui/modifiers";
import {
  BASELINE_DATA_STATUS_LABEL,
  BASELINE_DOMAIN_LABEL,
  BaselineDataStatus,
  type BaselineDomain,
  type RecordBaselineRequest,
} from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Segmented } from "@/components/segmented";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useBaseline, useSetBaseline } from "@/hooks/passport/use-baseline";
import { parseLocalDate, toIsoDate } from "@/lib/format";
import { brand, colors, type } from "@/theme/colors";
import { api } from "@/services";

const STATUS_OPTIONS = BaselineDataStatus.options.map((value) => ({ value, label: BASELINE_DATA_STATUS_LABEL[value] }));

export function BaselineSheet({ profileId, domain }: { profileId: string; domain: BaselineDomain }) {
  const current = useBaseline(profileId).data?.domains.find((d) => d.domain === domain)?.current ?? null;
  const setBaseline = useSetBaseline();
  const [status, setStatus] = useState<BaselineDataStatus>(current?.status ?? "TERSEDIA");
  const [finding, setFinding] = useState(current?.finding ?? "");
  const [measuredOn, setMeasuredOn] = useState(current?.measuredOn ?? toIsoDate(new Date()));
  const [source, setSource] = useState(current?.source ?? "");
  const [reason, setReason] = useState(current?.reason ?? "");
  const [changeReason, setChangeReason] = useState("");

  const body: RecordBaselineRequest =
    status === "TERSEDIA"
      ? { status, finding: finding.trim(), measuredOn, source: source.trim() }
      : { status, reason: reason.trim() };
  const ready =
    (status === "TERSEDIA" ? !!finding.trim() && !!source.trim() : reason.trim().length >= 5) &&
    (!current || changeReason.trim().length >= 5);

  const save = useMutation({
    mutationFn: () =>
      api.member.v1.passport.recordBaseline(profileId, domain, current ? { ...body, changeReason: changeReason.trim() } : body),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setBaseline(view);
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
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={[type.title, { fontSize: 26, lineHeight: 32 }]}>
          {BASELINE_DOMAIN_LABEL[domain]}
        </Text>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          Isi dari hasil skrining atau asesmen terverifikasi. Bila belum ada data, catat alasannya. Jangan menulis angka
          perkiraan.
        </Text>
      </View>
      <Segmented value={status} options={STATUS_OPTIONS} onChange={setStatus} testIDPrefix="baseline-status" />
      {status === "TERSEDIA" ? (
        <>
          <TextField
            testID="baseline-finding"
            label="Temuan awal"
            placeholder="Nilai, satuan, dan catatan singkat"
            value={finding}
            onChangeText={setFinding}
            multiline
            maxLength={2000}
          />
          <TextField
            testID="baseline-source"
            label="Sumber / metode"
            placeholder="Mis. timbangan Hub, wawancara asesmen"
            value={source}
            onChangeText={setSource}
            maxLength={200}
          />
          <View style={{ gap: 10 }}>
            <Text style={{ color: colors.secondaryLabel, fontSize: 17 }}>Tanggal pengukuran</Text>
            <Host matchContents style={{ alignSelf: "flex-start" }}>
              <DatePicker
                testID="baseline-date"
                selection={parseLocalDate(measuredOn)}
                range={{ start: new Date(2020, 0, 1), end: new Date() }}
                displayedComponents={["date"]}
                onDateChange={(date) => setMeasuredOn(toIsoDate(date))}
                modifiers={[datePickerStyle("compact"), environment("locale", "id_ID"), tint(brand.primary)]}
              />
            </Host>
          </View>
        </>
      ) : (
        <TextField
          testID="baseline-reason"
          label="Alasan"
          placeholder="Mis. alat belum tersedia, belum dijadwalkan"
          value={reason}
          onChangeText={setReason}
          multiline
          maxLength={500}
        />
      )}
      {current && (
        <TextField
          testID="baseline-change-reason"
          label="Alasan perubahan"
          hint={`Versi ${current.version} tetap tersimpan sebagai riwayat.`}
          placeholder="Minimal 5 karakter"
          value={changeReason}
          onChangeText={setChangeReason}
          multiline
          maxLength={500}
        />
      )}
      <InlineError error={save.error} />
      <Button
        testID="baseline-save"
        label="Simpan baseline"
        loading={save.isPending}
        disabled={!ready}
        onPress={() => save.mutate()}
      />
    </ScrollView>
  );
}
