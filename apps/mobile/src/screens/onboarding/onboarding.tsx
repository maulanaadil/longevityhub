import type { ProfileView, RegisterProfileRequest, TokenResponse } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInLeft, FadeInRight, ReduceMotion, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { TopBar } from "@/components/header";
import { InlineError } from "@/components/states";
import { useSetRegistration } from "@/hooks/use-registration";
import { api, ApiError } from "@/lib/api";
import { keys, queryClient } from "@/lib/query";
import { useSession } from "@/lib/session";
import { useOnboarding, type OnboardingDraft } from "@/stores/onboarding";
import { colors, type } from "@/theme/colors";

import { STEP_COMPONENT, STEP_COPY } from "./steps";
import {
  FIELD_STEP,
  fieldErrorsFrom,
  isStepFilled,
  normalizePhone,
  PROFILE_STEPS,
  SIGN_UP_STEPS,
  validateStep,
  type Field,
  type FieldErrors,
} from "./validation";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ENTER_FORWARD = FadeInRight.duration(260).easing(EASE_OUT);
const ENTER_BACK = FadeInLeft.duration(260).easing(EASE_OUT);
const ENTER_REDUCED = FadeIn.duration(160).reduceMotion(ReduceMotion.Never);

type Mode = "sign-up" | "complete-profile";

const profileBody = (d: OnboardingDraft): RegisterProfileRequest => ({
  fullName: d.fullName.trim(),
  birthDate: d.birthDate,
  sex: d.sex!,
  hubId: d.hubId!,
});

const isRegistrationSettled = (error: unknown) =>
  error instanceof ApiError && (error.code === "REGISTRATION_ALREADY_EXISTS" || error.status === 401);

export function Onboarding({ mode }: { mode: Mode }) {
  const steps = mode === "sign-up" ? SIGN_UP_STEPS : PROFILE_STEPS;
  const [{ index, back }, setPosition] = useState({ index: 0, back: false });
  const [errors, setErrors] = useState<FieldErrors>({});
  const draft = useOnboarding();
  const setTokens = useSession((s) => s.setTokens);
  const setRegistration = useSetRegistration();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();

  const step = steps[index]!;
  const last = index === steps.length - 1;
  const Step = STEP_COMPONENT[step];
  const copy = STEP_COPY[step];

  const goTo = (next: number) => setPosition({ index: next, back: next < index });

  const showFieldErrors = (fieldErrors: FieldErrors) => {
    const fields = Object.keys(fieldErrors) as Field[];
    if (!fields.length) return false;
    setErrors(fieldErrors);
    const target = steps.indexOf(FIELD_STEP[fields[0]!]);
    if (target >= 0) goTo(target);
    return true;
  };

  const signUp = useMutation({
    mutationFn: async () => {
      const d = useOnboarding.getState();
      let tokens = d.pendingTokens;
      if (!tokens) {
        tokens = await api.public<TokenResponse>("/v1/auth/sign-up", {
          phone: normalizePhone(d.phone),
          password: d.password,
          ...(d.email.trim() ? { email: d.email.trim() } : {}),
        });
        d.set({ pendingTokens: tokens });
      }
      try {
        const profile = await api.post<ProfileView>("/v1/me/registration", profileBody(d), {
          accessToken: tokens.accessToken,
        });
        return { tokens, profile };
      } catch (error) {
        if (isRegistrationSettled(error)) return { tokens, profile: null };
        throw error;
      }
    },
    onSuccess: async ({ tokens, profile }) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (profile) setRegistration(profile);
      else queryClient.removeQueries({ queryKey: keys.registration });
      await setTokens(tokens);
      const store = useOnboarding.getState();
      if (profile) store.reset();
      else store.set({ pendingTokens: null, password: "" });
    },
    onError: (error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showFieldErrors(fieldErrorsFrom(error));
    },
  });

  const completeProfile = useMutation({
    mutationFn: () => api.post<ProfileView>("/v1/me/registration", profileBody(useOnboarding.getState())),
    onSuccess: (profile) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(profile);
      useOnboarding.getState().reset();
    },
    onError: (error) => {
      if (isRegistrationSettled(error)) {
        queryClient.invalidateQueries({ queryKey: keys.registration });
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showFieldErrors(fieldErrorsFrom(error));
    },
  });

  const submit = mode === "sign-up" ? signUp : completeProfile;
  const fieldErrorShown = Object.keys(fieldErrorsFrom(submit.error)).length > 0;

  const onContinue = () => {
    const stepErrors = validateStep(step, useOnboarding.getState());
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    if (last) {
      submit.mutate();
      return;
    }
    goTo(index + 1);
  };

  const onBack = () => {
    setErrors({});
    if (index > 0) {
      goTo(index - 1);
      return;
    }
    useOnboarding.getState().reset();
    router.back();
  };

  const update = (patch: Partial<OnboardingDraft>) => {
    draft.set(patch);
    if (Object.keys(errors).length) setErrors({});
  };

  const entering = reduced ? ENTER_REDUCED : back ? ENTER_BACK : ENTER_FORWARD;
  const submitLabel = mode === "sign-up" ? "Daftar" : "Kirim data pendaftaran";

  return (
    <View testID={`onboarding-${mode}`} style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar
        onBack={mode === "sign-up" || index > 0 ? onBack : undefined}
        progress={(index + 1) / steps.length}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: insets.bottom + 32 }}>
          <Animated.View key={step} entering={entering} style={{ gap: 32 }}>
            <View style={{ gap: 10 }}>
              {mode === "complete-profile" && index === 0 && (
                <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
                  Akun Anda sudah dibuat. Lengkapi data diri agar admin Hub dapat memverifikasi pendaftaran Anda.
                </Text>
              )}
              <Text accessibilityRole="header" testID={`onboarding-title-${step}`} style={type.title}>
                {copy.title}
              </Text>
              {copy.subtitle && <Text style={{ color: colors.secondaryLabel, fontSize: 17, lineHeight: 24 }}>{copy.subtitle}</Text>}
            </View>
            <Step draft={draft} update={update} errors={errors} onSubmitEditing={onContinue} />
            {last && !fieldErrorShown && <InlineError error={submit.error} />}
            <Button
              testID={last ? "onboarding-submit" : `onboarding-continue-${step}`}
              label={last ? submitLabel : "Lanjut"}
              loading={last && submit.isPending}
              disabled={!isStepFilled(step, draft)}
              onPress={onContinue}
            />
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
