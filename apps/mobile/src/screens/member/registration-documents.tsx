import {
  MOTIVATION_VIDEO_MAX_SECONDS,
  type RegistrationDocumentType,
  type RegistrationDocumentView,
} from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Device from "expo-device";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { KtpCamera } from "@/components/ktp-camera";
import { ScreenScroll } from "@/components/screen";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { uploadDocument, useRegistration, useSetRegistration, type PickedDocument } from "@/hooks/registration/use-registration";
import { formatDateTime } from "@/lib/format";
import { compressVideo, uploadLabel, type UploadProgress } from "@/lib/upload";
import { colors } from "@/theme/colors";

const VIDEO_MAX_MINUTES = MOTIVATION_VIDEO_MAX_SECONDS / 60;

type Source = "camera" | "library";

type DocumentGuide = {
  type: RegistrationDocumentType;
  title: string;
  points: string[];
  camera: string;
};

export const HEALTH_DOCUMENT: DocumentGuide = {
  type: "DOKUMEN_KESEHATAN",
  title: "Surat dokter (opsional)",
  points: [
    "Lampirkan surat keterangan sehat dari dokter atau hasil pemeriksaan kesehatan terbaru.",
    "Dokumen ini membantu Admin Hub meninjau ulang pendaftaran Anda.",
  ],
  camera: "Foto dokumen",
};

const DOCUMENTS: DocumentGuide[] = [
  {
    type: "KTP",
    title: "Foto KTP",
    points: [
      "Gunakan KTP asli yang masih berlaku, bukan fotokopi.",
      "Pastikan seluruh kartu terlihat, tidak buram, dan tidak terkena pantulan cahaya.",
      "Admin Hub mencocokkan nama dan tanggal lahir dengan data pendaftaran Anda.",
    ],
    camera: "Foto KTP",
  },
  {
    type: "VIDEO_MOTIVASI",
    title: "Video perkenalan",
    points: [
      "Perkenalkan diri Anda dan ceritakan kenapa ingin bergabung dengan Hub.",
      "Sampaikan target kesehatan yang ingin Anda capai.",
      `Durasi maksimal ${VIDEO_MAX_MINUTES} menit, wajah terlihat jelas.`,
    ],
    camera: "Rekam video",
  },
];

const cameraAvailable = () => {
  if (Device.isDevice) return true;
  Alert.alert("Kamera tidak tersedia", "Simulator tidak memiliki kamera. Gunakan Pilih dari galeri.");
  return false;
};

const pick = async (type: RegistrationDocumentType, source: Source): Promise<PickedDocument | null> => {
  const video = type === "VIDEO_MOTIVASI";
  if (source === "camera" && !cameraAvailable()) return null;
  if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    Alert.alert("Izin kamera diperlukan", "Aktifkan akses kamera untuk LongevityHub di Pengaturan.");
    return null;
  }
  const options: ImagePicker.ImagePickerOptions = video
    ? { mediaTypes: ["videos"], videoMaxDuration: MOTIVATION_VIDEO_MAX_SECONDS, allowsEditing: true }
    : {
        mediaTypes: ["images"],
        quality: 0.8,
        // iOS hands gallery photos over as HEIC by default, which desktop browsers in the dashboard cannot show.
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      };
  const result =
    source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;
  if (video && asset.duration && asset.duration > (MOTIVATION_VIDEO_MAX_SECONDS + 1) * 1000) {
    Alert.alert("Video terlalu panjang", `Pilih atau rekam video maksimal ${VIDEO_MAX_MINUTES} menit.`);
    return null;
  }
  if (video)
    return { type, uri: asset.uri, fileName: asset.fileName ?? "video-perkenalan.mp4", contentType: "video/mp4" };
  const contentType = asset.mimeType === "image/png" ? "image/png" : "image/jpeg";
  const name = type === "KTP" ? "ktp" : "surat-dokter";
  return {
    type,
    uri: asset.uri,
    fileName: asset.fileName ?? `${name}.${contentType === "image/png" ? "png" : "jpg"}`,
    contentType,
    fileSize: asset.fileSize,
  };
};

export function RegistrationDocuments() {
  const registration = useRegistration();
  const profile = registration.data;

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
        <ScreenScroll testID="registration-documents" hasTopBar>
          <Title subtitle="Admin Hub memeriksa KTP dan video Anda sebelum menerbitkan Member ID.">
            KTP & video perkenalan
          </Title>
          {[...DOCUMENTS, ...(profile.reappliedAt ? [HEALTH_DOCUMENT] : [])].map((doc) => (
            <DocumentCard
              key={doc.type}
              {...doc}
              uploaded={profile.documents.find((d) => d.type === doc.type)}
              editable={profile.status === "MENUNGGU_VERIFIKASI"}
            />
          ))}
          {profile.documentsComplete && (
            <Button testID="documents-done" label="Selesai" variant="secondary" onPress={() => router.back()} />
          )}
        </ScreenScroll>
      )}
    </View>
  );
}

export function DocumentCard({
  type,
  title,
  points,
  camera,
  uploaded,
  editable,
}: DocumentGuide & { uploaded: RegistrationDocumentView | undefined; editable: boolean }) {
  const setRegistration = useSetRegistration();
  const [progress, setProgress] = useState<UploadProgress>({ stage: "preparing" });
  const [compressing, setCompressing] = useState<number | null>(null);
  const [source, setSource] = useState<Source>("camera");
  const [framing, setFraming] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  const upload = useMutation({
    mutationFn: async (file: PickedDocument) => {
      const ready = file.type === "VIDEO_MOTIVASI" ? { ...file, ...(await compressVideo(file, setCompressing)) } : file;
      setCompressing(null);
      return uploadDocument(ready, setProgress);
    },
    onSettled: () => setCompressing(null),
    onSuccess: (profile, file) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (file.contentType.startsWith("image/")) setPreview(file.uri);
      setRegistration(profile);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const progressLabel =
    compressing !== null ? `Mengompres video ${Math.round(compressing * 100)}%` : uploadLabel(progress);

  const choose = async (from: Source) => {
    setSource(from);
    if (type === "KTP" && from === "camera") {
      if (cameraAvailable()) setFraming(true);
      return;
    }
    const file = await pick(type, from);
    if (file) upload.mutate(file);
  };

  return (
    <Card title={title} testID={`document-${type}`}>
      <StatusPill
        label={uploaded ? "Terunggah" : "Belum diunggah"}
        tone={uploaded ? "success" : "neutral"}
        testID={`document-${type}-status`}
      />
      <View style={{ gap: 8 }}>
        {points.map((p) => (
          <View key={p} style={{ flexDirection: "row", gap: 10 }}>
            <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>•</Text>
            <Text style={{ flex: 1, color: colors.label, fontSize: 15, lineHeight: 21 }}>{p}</Text>
          </View>
        ))}
      </View>
      {uploaded && preview && (
        <Image
          testID={`document-${type}-preview`}
          source={{ uri: preview }}
          contentFit={type === "KTP" ? "cover" : "contain"}
          style={{
            width: "100%",
            aspectRatio: type === "KTP" ? 85.6 / 53.98 : 3 / 4,
            borderRadius: 12,
            backgroundColor: colors.fill,
          }}
        />
      )}
      {uploaded && (
        <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>
          {`${uploaded.fileName} · ${formatDateTime(uploaded.uploadedAt)}`}
        </Text>
      )}
      <InlineError error={upload.error} />
      {upload.isError && upload.variables && (
        <Button
          testID={`document-${type}-retry`}
          label="Coba unggah lagi"
          variant="secondary"
          onPress={() => upload.mutate(upload.variables!)}
        />
      )}
      {upload.isPending && type === "VIDEO_MOTIVASI" && (
        <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Jangan tutup aplikasi sampai video selesai terunggah.</Text>
      )}
      {type === "KTP" && (
        <KtpCamera
          visible={framing}
          onClose={() => setFraming(false)}
          onCapture={(uri) => {
            setFraming(false);
            upload.mutate({ type, uri, fileName: "ktp.jpg", contentType: "image/jpeg" });
          }}
        />
      )}
      {editable && (
        <View style={{ gap: 10 }}>
          <Button
            testID={`document-${type}-camera`}
            label={upload.isPending && source === "camera" ? progressLabel : uploaded ? `${camera} ulang` : camera}
            variant={uploaded ? "secondary" : "primary"}
            loading={upload.isPending && source === "camera"}
            disabled={upload.isPending}
            onPress={() => choose("camera")}
          />
          <Button
            testID={`document-${type}-library`}
            label={upload.isPending && source === "library" ? progressLabel : "Pilih dari galeri"}
            variant="outline"
            loading={upload.isPending && source === "library"}
            disabled={upload.isPending}
            onPress={() => choose("library")}
          />
        </View>
      )}
    </Card>
  );
}
