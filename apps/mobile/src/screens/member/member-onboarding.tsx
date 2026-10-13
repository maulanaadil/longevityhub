import { ONBOARDING_GUIDE, type MembershipView, type ProfileView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInLeft, FadeInRight, ReduceMotion, useReducedMotion } from "react-native-reanimated";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { MySchedulesCard } from "@/components/schedule";
import { ScreenScroll } from "@/components/screen";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { useRegistration, useSetRegistration } from "@/hooks/use-registration";
import { api } from "@/lib/api";
import { brand, colors } from "@/theme/colors";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ENTER_FORWARD = FadeInRight.duration(260).easing(EASE_OUT);
const ENTER_BACK = FadeInLeft.duration(260).easing(EASE_OUT);
const ENTER_REDUCED = FadeIn.duration(160).reduceMotion(ReduceMotion.Never);

const SECTIONS = ONBOARDING_GUIDE.sections;


export function MemberOnboarding() {
  const registration = useRegistration();
  const setRegistration = useSetRegistration();
  const reduced = useReducedMotion();
  const [{ index, back }, setPosition] = useState({ index: 0, back: false });

  const complete = useMutation({
    mutationFn: () => api.post<ProfileView>("/v1/me/onboarding", { version: ONBOARDING_GUIDE.version }),
    onSuccess: (profile) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(profile);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  if (registration.data === undefined) {
    if (registration.error) return <ErrorState error={registration.error} onRetry={() => registration.refetch()} />;
    return <LoadingState />;
  }

  const membership = registration.data?.membership ?? null;
  const readOnly = !membership || (!!membership.onboardingCompletedAt && !complete.isSuccess);
  const section = SECTIONS[index]!;
  const last = index === SECTIONS.length - 1;

  const goTo = (next: number) => setPosition({ index: next, back: next < index });

  const onContinue = () => {
    if (!last) goTo(index + 1);
    else if (readOnly) router.back();
    else complete.mutate();
  };

  const onBack = () => (index > 0 ? goTo(index - 1) : router.back());

  const entering = reduced ? ENTER_REDUCED : back ? ENTER_BACK : ENTER_FORWARD;

  return (
    <View testID="member-onboarding" style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={onBack} progress={(index + 1) / SECTIONS.length} />
      <ScreenScroll hasTopBar>
        <Animated.View key={section.code} entering={entering} style={{ gap: 32 }}>
          <Title subtitle={section.intro} testID={`member-onboarding-title-${section.code}`}>
            {section.title}
          </Title>
          {section.code === "COACH" && <CoachIntro membership={membership} />}
          {section.code === "JADWAL" && membership && <MySchedulesCard />}
          <Points points={section.points} warning={"warning" in section ? section.warning : undefined} />
          {last && <InlineError error={complete.error} />}
          <Button
            testID={last ? "member-onboarding-submit" : `member-onboarding-continue-${section.code}`}
            label={last ? (readOnly ? "Selesai" : "Saya sudah memahami") : "Lanjut"}
            loading={last && complete.isPending}
            onPress={onContinue}
          />
        </Animated.View>
      </ScreenScroll>
    </View>
  );
}

function CoachIntro({ membership }: { membership: MembershipView | null }) {
  return (
    <Card title="Health Coach Anda" testID="member-onboarding-coach">
      {membership?.coach ? (
        <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>
          {membership.coach.name}
        </Text>
      ) : (
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          Health Coach Anda akan ditentukan Admin Hub dan dikenalkan pada pertemuan pertama.
        </Text>
      )}
    </Card>
  );
}

function Points({ points, warning }: { points: readonly string[]; warning?: string }) {
  return (
    <View style={{ gap: 16 }}>
      {points.map((point) => (
        <View key={point} style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 9, backgroundColor: brand.primary }} />
          <Text selectable style={{ flex: 1, color: colors.label, fontSize: 17, lineHeight: 24 }}>
            {point}
          </Text>
        </View>
      ))}
      {warning && (
        <View
          testID="member-onboarding-red-flag"
          style={{
            flexDirection: "row",
            gap: 12,
            padding: 16,
            borderRadius: 16,
            borderCurve: "continuous",
            backgroundColor: brand.dangerTint,
          }}>
          <SymbolView
            name={{ ios: "exclamationmark.triangle.fill", android: "warning", web: "warning" }}
            tintColor={brand.danger}
            size={18}
          />
          <Text selectable style={{ flex: 1, color: brand.danger, fontSize: 15, lineHeight: 21, fontWeight: "600" }}>
            {warning}
          </Text>
        </View>
      )}
    </View>
  );
}
