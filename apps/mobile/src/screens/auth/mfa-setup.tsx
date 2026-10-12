import type { TokenResponse } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { ScrollView, Text } from "react-native";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { InlineError, LoadingState } from "@/components/states";
import { TextField } from "@/components/text-field";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

export function MfaSetup() {
  const [code, setCode] = useState("");
  const { setTokens, signOut } = useSession.getState();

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
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, paddingTop: 72, gap: 20 }}>
      <Text style={{ color: colors.label, fontSize: 28, fontWeight: "700" }}>Verifikasi dua langkah</Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Akun staf wajib memakai verifikasi dua langkah. Tambahkan kunci di bawah ke aplikasi autentikator, lalu masukkan kode
        6 digit.
      </Text>
      <InlineError error={enroll.error} />
      {enroll.data && (
        <Card title="Kunci autentikator">
          <Text selectable testID="mfa-secret" style={{ color: colors.label, fontSize: 17, fontFamily: "Menlo", letterSpacing: 1 }}>
            {enroll.data.secret}
          </Text>
        </Card>
      )}
      <TextField
        testID="mfa-code"
        label="Kode 6 digit"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        maxLength={6}
        value={code}
        onChangeText={setCode}
      />
      <InlineError error={verify.error} />
      <Button testID="mfa-verify" label="Aktifkan" loading={verify.isPending} disabled={code.length !== 6} onPress={() => verify.mutate()} />
      <Button label="Keluar" variant="secondary" onPress={() => signOut()} />
    </ScrollView>
  );
}
