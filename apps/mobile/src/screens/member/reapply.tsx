import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { View } from "react-native";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { Detail } from "@/components/profile";
import { ScreenScroll } from "@/components/screen";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { useRegistration, useSetRegistration } from "@/hooks/registration/use-registration";
import { DocumentCard, HEALTH_DOCUMENT } from "@/screens/member/registration-documents";
import { colors } from "@/theme/colors";
import { api } from "@/services";

export function Reapply() {
  const registration = useRegistration();
  const setRegistration = useSetRegistration();
  const profile = registration.data;

  const submit = useMutation({
    mutationFn: () => api.member.v1.registration.reapply(),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(view);
      router.replace("/registration-documents");
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {!profile ? (
        registration.error ? (
          <ErrorState error={registration.error} onRetry={() => registration.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll testID="reapply" hasTopBar>
          <Title subtitle="Tidak ada batas waktu. Admin Hub akan meninjau kembali pendaftaran Anda, lalu Anda dapat memperbarui KTP dan video bila perlu.">
            Ajukan ulang pendaftaran
          </Title>
          {profile.rejectionReason && (
            <Card title="Alasan penolakan">
              <Detail label="Dari Admin Hub" value={profile.rejectionReason} />
            </Card>
          )}
          <DocumentCard
            {...HEALTH_DOCUMENT}
            uploaded={profile.documents.find((d) => d.type === HEALTH_DOCUMENT.type)}
            editable={profile.status === "DITOLAK"}
          />
          <InlineError error={submit.error} />
          <Button
            testID="reapply-submit"
            label="Ajukan ulang"
            loading={submit.isPending}
            disabled={profile.status !== "DITOLAK"}
            onPress={() => submit.mutate()}
          />
        </ScreenScroll>
      )}
    </View>
  );
}
