import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { Title, TopBar } from "@/components/header";
import { OptionRow } from "@/components/option-row";
import { ScreenScroll } from "@/components/screen";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { useRegistration } from "@/hooks/registration/use-registration";
import { useMemberProgramCache, useProgramCoaches } from "@/hooks/program/use-program";
import { colors } from "@/theme/colors";
import { api } from "@/services";

export function ChooseCoachScreen() {
  const coaches = useProgramCoaches();
  const profile = useRegistration().data;
  const cache = useMemberProgramCache();
  const current = profile?.program?.coach?.userId ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? current;

  const save = useMutation({
    mutationFn: () => api.member.v1.program.chooseCoach(selected!),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
      router.dismissTo("/home");
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  if (coaches.isPending) return <LoadingState />;
  if (coaches.isError) return <ErrorState error={coaches.error} onRetry={() => coaches.refetch()} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll testID="choose-coach" hasTopBar>
        <Title
          subtitle={`Health Coach ${profile?.hubName ?? "Hub"} mendampingi Anda 12 minggu: sesi coaching 1:1 sekitar 15 menit, seminggu sekali, di jam yang Anda pilih.`}>
          {current ? "Ganti Health Coach" : "Pilih Health Coach"}
        </Title>
        {coaches.data.length === 0 ? (
          <EmptyState
            testID="choose-coach-empty"
            title="Belum ada Health Coach di Hub Anda"
            message="Admin Hub sedang menyiapkannya. Coba lagi nanti atau hubungi Admin Hub."
          />
        ) : (
          <>
            <View style={{ gap: 12 }}>
              {coaches.data.map((c) => (
                <OptionRow
                  key={c.userId}
                  testID={`choose-coach-${c.userId}`}
                  label={c.name}
                  description={c.userId === current ? "Pilihan Anda saat ini" : null}
                  selected={selected === c.userId}
                  onPress={() => setPicked(c.userId)}
                />
              ))}
            </View>
            <InlineError error={save.error} />
            <View style={{ gap: 10 }}>
              <Button
                testID="choose-coach-save"
                label={selected ? "Pilih Health Coach ini" : "Pilih Health Coach"}
                loading={save.isPending}
                disabled={!selected || selected === current}
                onPress={() => save.mutate()}
              />
              <Text style={{ color: colors.secondaryLabel, fontSize: 13, textAlign: "center", lineHeight: 18 }}>
                Admin Hub lalu menjadwalkan mulai program dan sesi komunitas Anda. Pilihan masih bisa diganti sampai
                jadwal dibuat.
              </Text>
            </View>
          </>
        )}
      </ScreenScroll>
    </View>
  );
}
