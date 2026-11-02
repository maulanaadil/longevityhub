import type { BaselineDomain } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { View } from "react-native";

import { BaselineDomainCard } from "@/components/baseline";
import { Button } from "@/components/button";
import { Title, TopBar } from "@/components/header";
import { ScreenScroll } from "@/components/screen";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { useBaseline, useSetBaseline } from "@/hooks/passport/use-baseline";
import { useRole } from "@/lib/session";
import { colors } from "@/theme/colors";
import { api } from "@/services";

export function StaffBaseline({ profileId }: { profileId: string }) {
  const baseline = useBaseline(profileId);
  const setBaseline = useSetBaseline();
  const { user } = useRole();
  const view = baseline.data;
  const isValidator = !!view?.coach && view.coach.userId === user?.id;

  const validate = useMutation({
    mutationFn: (domain: BaselineDomain) => api.member.v1.passport.validateBaseline(profileId, domain),
    onSuccess: (next) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setBaseline(next);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const validated = view?.domains.filter((d) => d.current?.validatedAt).length ?? 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {!view ? (
        baseline.error ? (
          <ErrorState error={baseline.error} onRetry={() => baseline.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll testID="staff-baseline" hasTopBar>
          <Title
            subtitle={`${view.passportNumber} · ${validated} dari 8 domain tervalidasi${
              view.coach ? ` · validator ${view.coach.name}` : " · Health Coach belum ditentukan"
            }`}>
            {`Baseline ${view.fullName}`}
          </Title>
          <InlineError error={validate.error} />
          {view.domains.map(({ domain, current }, index) => (
            <BaselineDomainCard key={domain} index={index} domain={domain} entry={current}>
              <View style={{ gap: 10 }}>
                {isValidator && current && !current.validatedAt && (
                  <Button
                    testID={`baseline-${domain}-validate`}
                    label="Validasi"
                    loading={validate.isPending && validate.variables === domain}
                    disabled={validate.isPending}
                    onPress={() => validate.mutate(domain)}
                  />
                )}
                <Button
                  testID={`baseline-${domain}-edit`}
                  label={current ? "Perbarui" : "Isi baseline"}
                  variant={current ? "outline" : "secondary"}
                  onPress={() => router.push(`/baseline-domain/${profileId}/${domain}`)}
                />
              </View>
            </BaselineDomainCard>
          ))}
        </ScreenScroll>
      )}
    </View>
  );
}
