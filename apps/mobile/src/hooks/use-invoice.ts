import {
  PROOF_MAX_BYTES,
  type BillingPeriod,
  type InvoiceView,
  type ProfileView,
  type ProofUploadResponse,
} from "@repo/contracts";
import { useQueryClient } from "@tanstack/react-query";

import { api, ApiError, reachableUploadUrl } from "@/lib/api";
import { keys } from "@/lib/query";

export const isEligible = (profile: Pick<ProfileView, "screening">) =>
  profile.screening?.eligibility === "LAYAK" || profile.screening?.eligibility === "LAYAK_BERSYARAT";

export const isOpenInvoice = (invoice: InvoiceView | null | undefined) =>
  invoice?.status === "MENUNGGU_PEMBAYARAN" || invoice?.status === "MENUNGGU_VERIFIKASI";

export const useSetInvoice = () => {
  const client = useQueryClient();
  return (invoice: InvoiceView) => {
    client.setQueryData<ProfileView | null>(
      keys.registration,
      (profile) => profile && { ...profile, invoice: invoice.status === "DIBATALKAN" ? null : invoice },
    );
    if (invoice.status === "DIBATALKAN") client.invalidateQueries({ queryKey: keys.registration });
  };
};

export const createInvoice = (packageId: string, period: BillingPeriod) =>
  api.post<InvoiceView>("/v1/me/invoices", { packageId, period });

export const cancelInvoice = (invoiceId: string) => api.post<InvoiceView>(`/v1/me/invoices/${invoiceId}/cancel`);

export type PickedProof = {
  uri: string;
  fileName: string;
  contentType: "image/jpeg" | "image/png";
  fileSize?: number;
};

export type UploadStage = "preparing" | "uploading" | "confirming";

export const uploadProof = async (invoiceId: string, file: PickedProof, onStage: (stage: UploadStage) => void) => {
  onStage("preparing");
  const blob = await (await fetch(file.uri)).blob();
  const sizeBytes = blob.size || file.fileSize || 0;
  if (sizeBytes > PROOF_MAX_BYTES) throw new Error("Ukuran berkas maksimal 10 MB.");

  const target = await api.post<ProofUploadResponse>(`/v1/me/invoices/${invoiceId}/proofs/upload-url`, {
    fileName: file.fileName,
    contentType: file.contentType,
    sizeBytes,
  });

  onStage("uploading");
  let res: Response;
  try {
    res = await fetch(reachableUploadUrl(target.uploadUrl), { method: target.method, headers: target.headers, body: blob });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Tidak dapat mengunggah berkas. Periksa koneksi Anda.");
  }
  if (!res.ok) throw new ApiError(res.status, "UPSTREAM_UNAVAILABLE", "Unggah berkas gagal, coba lagi.");

  onStage("confirming");
  return api.post<InvoiceView>(`/v1/me/invoices/${invoiceId}/proofs/${target.proofId}/confirm`);
};
