import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useIntro } from "@/lib/intro";
import { useResultEnter } from "@/lib/motion";
import { Button } from "@/components/button";
import { Title, TopBar } from "@/components/header";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { ApiError } from "@/config/http";
import { api } from "@/services";
import { useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

export function SignIn() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const totpEnter = useResultEnter();
  const setTokens = useSession((s) => s.setTokens);
  const insets = useSafeAreaInsets();

  const signIn = useMutation({
    mutationFn: () =>
      api.identity.v1.auth.signIn({
        identifier: identifier.trim(),
        password,
        ...(needsTotp && totpCode ? { totpCode } : {}),
      }),
    onSuccess: async (tokens) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Keyboard.dismiss();
      await useIntro.getState().start(tokens, () => setTokens(tokens));
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "MFA_REQUIRED") {
        setNeedsTotp(true);
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    },
  });

  const mfaPrompt = signIn.error instanceof ApiError && signIn.error.code === "MFA_REQUIRED";

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: insets.bottom + 32, gap: 32 }}>
          <Title subtitle={needsTotp ? "Akun staf memerlukan kode verifikasi dua langkah." : undefined}>
            Masuk ke akun Anda
          </Title>
          <View style={{ gap: 24 }}>
            <TextField
              testID="sign-in-identifier"
              label="Nomor telepon atau email"
              placeholder="0812… atau nama@contoh.com"
              autoCapitalize="none"
              autoComplete="username"
              value={identifier}
              onChangeText={setIdentifier}
            />
            <TextField
              testID="sign-in-password"
              label="Kata sandi"
              placeholder="Kata sandi"
              secureTextEntry
              textContentType="password"
              value={password}
              onChangeText={setPassword}
            />
            {needsTotp && (
              <Animated.View entering={totpEnter}>
                <TextField
                  autoFocus
                  testID="sign-in-totp"
                  label="Kode verifikasi dua langkah"
                  placeholder="6 digit"
                  hint="Buka aplikasi autentikator Anda dan masukkan 6 digit kode."
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  maxLength={6}
                  value={totpCode}
                  onChangeText={setTotpCode}
                />
              </Animated.View>
            )}
          </View>
          {!mfaPrompt && <InlineError error={signIn.error} />}
          <Button
            testID="sign-in-submit"
            label="Masuk"
            loading={signIn.isPending}
            disabled={!identifier || !password || (needsTotp && totpCode.length !== 6)}
            onPress={() => signIn.mutate()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
