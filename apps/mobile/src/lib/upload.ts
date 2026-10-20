import { Video } from "react-native-compressor";

import { ApiError, reachableUploadUrl } from "@/lib/api";

export type PickedFile = {
  uri: string;
  fileName: string;
  contentType: string;
  fileSize?: number;
};

export type UploadStage = "preparing" | "uploading" | "confirming";

type UploadTarget = { uploadUrl: string; method: "PUT" | "POST"; headers: Record<string, string> };

/** Asks the API for a signed URL, then sends the bytes straight to storage. */
export const sendToStorage = async <T extends UploadTarget>(
  file: PickedFile,
  maxBytes: number,
  requestTarget: (sizeBytes: number) => Promise<T>,
  onStage: (stage: UploadStage) => void,
) => {
  onStage("preparing");
  const blob = await (await fetch(file.uri)).blob();
  const sizeBytes = blob.size || file.fileSize || 0;
  if (sizeBytes > maxBytes) throw new Error(`Ukuran berkas maksimal ${maxBytes / 1024 / 1024} MB.`);

  const target = await requestTarget(sizeBytes);

  onStage("uploading");
  let res: Response;
  try {
    res = await fetch(reachableUploadUrl(target.uploadUrl), { method: target.method, headers: target.headers, body: blob });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Tidak dapat mengunggah berkas. Periksa koneksi Anda.");
  }
  if (!res.ok) throw new ApiError(res.status, "UPSTREAM_UNAVAILABLE", "Unggah berkas gagal, coba lagi.");

  onStage("confirming");
  return target;
};

/** Phone cameras record 1080p+ (≈100 MB per minute); 720p at 1.5 Mbps keeps a 5-minute video around 60 MB. */
export const compressVideo = async (file: PickedFile, onProgress: (progress: number) => void) => {
  const uri = await Video.compress(file.uri, { compressionMethod: "manual", maxSize: 1280, bitrate: 1_500_000 }, onProgress);
  return { uri, fileName: file.fileName.replace(/\.\w+$/, "") + ".mp4", contentType: "video/mp4" as const };
};
