import type { TokenResponse } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ScrollView, Text } from "react-native";

import { Button } from "@/components/button";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

export function SignUp() {
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const setTokens = useSession((s) => s.setTokens);

  const signUp = useMutation({
    mutationFn: () =>
      api.public<TokenResponse>("/v1/auth/sign-up", {
        phone,
        password,
        ...(email.trim() ? { email: email.trim() } : {}),
      }),
    onSuccess: async (tokens) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await setTokens(tokens);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, gap: 18 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Setelah mendaftar, Anda menjadi Calon Member dan dapat melengkapi data pendaftaran.
      </Text>
      <TextField
        testID="sign-up-phone"
        label="Nomor telepon"
        placeholder="0812 3456 7890"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        value={phone}
        onChangeText={setPhone}
      />
      <TextField
        testID="sign-up-email"
        label="Email (opsional)"
        placeholder="nama@contoh.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
      />
      <TextField
        testID="sign-up-password"
        label="Kata sandi"
        hint="Minimal 10 karakter, tidak memuat nomor telepon Anda."
        secureTextEntry
        textContentType="password"
        value={password}
        onChangeText={setPassword}
      />
      <InlineError error={signUp.error} />
      <Button
        testID="sign-up-submit"
        label="Daftar"
        loading={signUp.isPending}
        disabled={!phone || password.length < 10}
        onPress={() => signUp.mutate()}
      />
    </ScrollView>
  );
}
