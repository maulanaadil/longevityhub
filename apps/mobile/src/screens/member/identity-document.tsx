import type { RegistrationView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import { Asset } from "expo-asset";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { ScrollView, Text } from "react-native";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { useRegistration, useSetRegistration } from "@/hooks/use-registration";
import { api, ApiError, reachableUploadUrl } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { colors } from "@/theme/colors";

type UploadResponse = { documentId: string; uploadUrl: string; method: "PUT" | "POST"; headers: Record<string, string> };
type Picked = { uri: string; fileName: string; contentType: "image/png" | "image/jpeg" };

const uploadDocument = async (file: Picked) => {
  const blob = await (await fetch(file.uri)).blob();
  const target = await api.post<UploadResponse>("/v1/me/registration/documents/upload-url", {
    type: "IDENTITAS",
    fileName: file.fileName,
    contentType: file.contentType,
    sizeBytes: blob.size,
  });
  const res = await fetch(reachableUploadUrl(target.uploadUrl), { method: target.method, headers: target.headers, body: blob });
  if (!res.ok) throw new ApiError(res.status, "UPSTREAM_UNAVAILABLE", "Unggah berkas gagal, coba lagi.");
  return api.post<RegistrationView>(`/v1/me/registration/documents/${target.documentId}/confirm`);
};

export function IdentityDocument() {
  const registration = useRegistration();
  const setRegistration = useSetRegistration();

  const upload = useMutation({
    mutationFn: uploadDocument,
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(view);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    upload.mutate({
      uri: asset.uri,
      fileName: asset.fileName ?? "identitas.jpg",
      contentType: asset.mimeType === "image/png" ? "image/png" : "image/jpeg",
    });
  };

  const useSample = async () => {
    const [asset] = await Asset.loadAsync(require("@/assets/images/sample-identity.png"));
    upload.mutate({ uri: asset!.localUri ?? asset!.uri, fileName: "contoh-ktp.png", contentType: "image/png" });
  };

  const v = registration.data;
  if (!v) {
    if (registration.error) return <ErrorState error={registration.error} onRetry={() => registration.refetch()} />;
    return <LoadingState />;
  }
  const current = v.documents.find((d) => d.type === "IDENTITAS" && d.uploadedAt);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 140 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Unggah foto KTP/paspor yang jelas. Dokumen disimpan secara privat dan hanya dapat dilihat petugas Hub yang meninjau.
      </Text>
      {current && (
        <Card title="Dokumen tersimpan">
          <Row label="Berkas" value={current.fileName} />
          <Row label="Diunggah" value={formatDateTime(current.uploadedAt)} />
        </Card>
      )}
      <InlineError error={upload.error} />
      <Button testID="document-pick" label={current ? "Ganti dokumen" : "Pilih dari galeri"} loading={upload.isPending} onPress={pick} />
      {__DEV__ && (
        <Button testID="document-sample" label="Gunakan dokumen contoh (demo)" variant="secondary" disabled={upload.isPending} onPress={useSample} />
      )}
    </ScrollView>
  );
}
