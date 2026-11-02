import { Video } from "react-native-compressor";

import { API_URL, ApiError } from "@/config/http";

/** Local fake-gcs URLs say `localhost`; on a physical device that host is the dev machine. */
export const reachableUploadUrl = (url: string) => url.replace("//localhost:", `//${new URL(API_URL).hostname}:`);

export type PickedFile = {
  uri: string;
  fileName: string;
  contentType: string;
  fileSize?: number;
};

export type UploadProgress = { stage: "preparing" } | { stage: "uploading"; percent: number } | { stage: "confirming" };

export const uploadLabel = (p: UploadProgress) =>
  p.stage === "uploading" ? `Mengunggah ${p.percent}%` : p.stage === "preparing" ? "Menyiapkan berkas…" : "Mengirim ke Admin Hub…";

const megabytes = (bytes: number) => `${Math.ceil(bytes / 1024 / 1024)} MB`;

type UploadTarget = { uploadUrl: string; method: "PUT" | "POST"; headers: Record<string, string> };

/** Asks the API for a signed URL, then sends the bytes straight to storage. */
export const sendToStorage = async <T extends UploadTarget>(
  file: PickedFile,
  maxBytes: number,
  requestTarget: (sizeBytes: number) => Promise<T>,
  onProgress: (progress: UploadProgress) => void,
) => {
  onProgress({ stage: "preparing" });
  const blob = await (await fetch(file.uri)).blob();
  const sizeBytes = blob.size || file.fileSize || 0;
  if (sizeBytes > maxBytes)
    throw new Error(
      `Berkas ${megabytes(sizeBytes)}, batasnya ${megabytes(maxBytes)}. Ambil ulang dengan kamera atau pilih berkas yang lebih kecil.`,
    );

  const target = await requestTarget(sizeBytes);

  onProgress({ stage: "uploading", percent: 0 });
  await putWithProgress(target, blob, (percent) => onProgress({ stage: "uploading", percent }));

  onProgress({ stage: "confirming" });
  return target;
};

/** fetch() in React Native cannot report upload progress; XMLHttpRequest can. */
const putWithProgress = (target: UploadTarget, body: Blob, onPercent: (percent: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(target.method, reachableUploadUrl(target.uploadUrl));
    Object.entries(target.headers).forEach(([name, value]) => xhr.setRequestHeader(name, value));
    xhr.upload.onprogress = (e) => e.lengthComputable && onPercent(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new ApiError(xhr.status, "UPSTREAM_UNAVAILABLE", "Unggah berkas gagal. Coba unggah lagi."));
    xhr.onerror = () =>
      reject(new ApiError(0, "NETWORK_ERROR", "Koneksi terputus saat mengunggah. Periksa internet Anda, lalu coba unggah lagi."));
    xhr.send(body);
  });

/** Phone cameras record 1080p+ (≈100 MB per minute); 720p at 1.5 Mbps keeps a 5-minute video around 60 MB. */
export const compressVideo = async (file: PickedFile, onProgress: (progress: number) => void) => {
  const uri = await Video.compress(file.uri, { compressionMethod: "manual", maxSize: 1280, bitrate: 1_500_000 }, onProgress);
  return { uri, fileName: file.fileName.replace(/\.\w+$/, "") + ".mp4", contentType: "video/mp4" as const };
};
