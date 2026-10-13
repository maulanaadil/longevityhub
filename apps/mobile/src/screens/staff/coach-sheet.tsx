import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { Button } from "@/components/button";
import { OptionRow } from "@/components/option-row";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { assignCoach, useCoaches } from "@/hooks/use-coaches";
import { useRegistrationDetail, useVerificationCache } from "@/hooks/use-verification";
import { colors, type } from "@/theme/colors";

export function CoachSheet({ profileId }: { profileId: string }) {
  const profile = useRegistrationDetail(profileId).data;
  const membership = profile?.membership;
  const coaches = useCoaches(profile?.hubId);
  const cache = useVerificationCache();
  const currentCoachId = membership?.coach?.userId ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? currentCoachId;

  const save = useMutation({
    mutationFn: ({ membershipId, coachUserId }: { membershipId: string; coachUserId: string }) =>
      assignCoach(membershipId, coachUserId),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const list = coaches.data;

  return (
    <ScrollView
      testID="coach-sheet"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 24, paddingTop: 32, gap: 24, flexGrow: 1 }}>
      <Text accessibilityRole="header" style={[type.title, { fontSize: 26, lineHeight: 32 }]}>
        {currentCoachId ? "Ganti Health Coach" : "Pilih Health Coach"}
      </Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        {`Health Coach ${profile?.hubName ?? "Hub"} yang akan mendampingi ${profile?.fullName ?? "member"} selama membership.`}
      </Text>

      {!list ? (
        coaches.error ? (
          <ErrorState error={coaches.error} onRetry={() => coaches.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : list.length === 0 ? (
        <EmptyState
          testID="coach-empty"
          title="Belum ada Health Coach di Hub ini"
          message="Tambahkan akun Health Coach untuk Hub ini dari dashboard admin."
        />
      ) : (
        <>
          <View style={{ gap: 12 }}>
            {list.map((coach) => (
              <OptionRow
                key={coach.userId}
                testID={`coach-${coach.userId}`}
                label={coach.name}
                description={coach.email}
                selected={selected === coach.userId}
                onPress={() => setPicked(coach.userId)}
              />
            ))}
          </View>
          <InlineError error={save.error} />
          <Button
            testID="coach-save"
            label="Simpan"
            loading={save.isPending}
            disabled={!membership || !selected || selected === currentCoachId}
            onPress={() =>
              membership && selected && save.mutate({ membershipId: membership.membershipId, coachUserId: selected })
            }
          />
        </>
      )}
    </ScrollView>
  );
}
