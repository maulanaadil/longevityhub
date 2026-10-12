import type { TokenResponse } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ScrollView } from "react-native";

import { Button } from "@/components/button";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

export function SignIn() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const setTokens = useSession((s) => s.setTokens);

  const signIn = useMutation({
    mutationFn: () =>
      api.public<TokenResponse>("/v1/auth/sign-in", {
        identifier: identifier.trim(),
        password,
        ...(needsTotp && totpCode ? { totpCode } : {}),
      }),
    onSuccess: async (tokens) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await setTokens(tokens);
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
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, gap: 18 }}>
      <TextField
        testID="sign-in-identifier"
        label="Nomor telepon atau email"
        autoCapitalize="none"
        autoComplete="username"
        value={identifier}
        onChangeText={setIdentifier}
      />
      <TextField
        testID="sign-in-password"
        label="Kata sandi"
        secureTextEntry
        textContentType="password"
        value={password}
        onChangeText={setPassword}
      />
      {needsTotp && (
        <TextField
          testID="sign-in-totp"
          label="Kode verifikasi dua langkah"
          hint="Buka aplikasi autentikator Anda dan masukkan 6 digit kode."
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          maxLength={6}
          value={totpCode}
          onChangeText={setTotpCode}
        />
      )}
      {!mfaPrompt && <InlineError error={signIn.error} />}
      <Button
        testID="sign-in-submit"
        label="Masuk"
        loading={signIn.isPending}
        disabled={!identifier || !password || (needsTotp && totpCode.length !== 6)}
        onPress={() => signIn.mutate()}
      />
    </ScrollView>
  );
}
