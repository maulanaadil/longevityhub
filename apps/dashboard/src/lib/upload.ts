import { ApiError } from "@/config/http";

type UploadTarget = {
  uploadUrl: string;
  method: "PUT" | "POST";
  headers: Record<string, string>;
};

/**
 * The browser cannot reach the storage bucket directly, so the server action asks
 * for a signed URL and forwards the bytes itself.
 */
export const sendToStorage = async <T extends UploadTarget>(
  file: File,
  requestTarget: (sizeBytes: number) => Promise<T>,
) => {
  const target = await requestTarget(file.size);
  const res = await fetch(target.uploadUrl, {
    method: target.method,
    headers: target.headers,
    body: await file.arrayBuffer(),
  }).catch(() => null);
  if (!res || !res.ok)
    throw new ApiError(
      res?.status ?? 0,
      "UPSTREAM_UNAVAILABLE",
      "Gambar gagal diunggah. Coba lagi.",
    );
  return target;
};
