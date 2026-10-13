import type { TokenResponse } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Title } from "@/components/header";
import { InlineError, LoadingState } from "@/components/states";
import { TextField } from "@/components/text-field";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

export function MfaSetup() {
  const [code, setCode] = useState("");
  const { setTokens, signOut } = useSession.getState();
  const insets = useSafeAreaInsets();

  const enroll = useMutation({
    mutationFn: () => api.post<{ secret: string; otpauthUrl: string }>("/v1/auth/mfa/enroll"),
  });
  const verify = useMutation({
    mutationFn: () => api.post<TokenResponse>("/v1/auth/mfa/verify", { code }),
    onSuccess: async (tokens) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await setTokens(tokens);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  useEffect(() => {
    enroll.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (enroll.isPending) return <LoadingState />;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingTop: insets.top + 40,
          paddingBottom: insets.bottom + 32,
          gap: 28,
        }}>
        <Title subtitle="Akun staf wajib memakai verifikasi dua langkah. Tambahkan kunci di bawah ke aplikasi autentikator, lalu masukkan kode 6 digit.">
          Verifikasi dua langkah
        </Title>
        <InlineError error={enroll.error} />
        {enroll.data && (
          <Card title="Kunci autentikator">
            <Text
              selectable
              testID="mfa-secret"
              style={{ color: colors.label, fontSize: 17, fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), letterSpacing: 1 }}>
              {enroll.data.secret}
            </Text>
          </Card>
        )}
        <TextField
          testID="mfa-code"
          label="Kode 6 digit"
          placeholder="000000"
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          maxLength={6}
          value={code}
          onChangeText={setCode}
        />
        <InlineError error={verify.error} />
        <View style={{ gap: 12 }}>
          <Button
            testID="mfa-verify"
            label="Aktifkan"
            loading={verify.isPending}
            disabled={code.length !== 6}
            onPress={() => verify.mutate()}
          />
          <Button label="Keluar" variant="outline" onPress={() => signOut()} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
