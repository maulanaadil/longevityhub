import {
  PROOF_MAX_BYTES,
  type BillingPeriod,
  type InvoiceView,
  type ProfileView,
  type ProofUploadResponse,
} from "@repo/contracts";
import { useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";
import { sendToStorage, type PickedFile, type UploadProgress } from "@/lib/upload";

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

export type PickedProof = PickedFile & { contentType: "image/jpeg" | "image/png" };

export const uploadProof = async (invoiceId: string, file: PickedProof, onProgress: (progress: UploadProgress) => void) => {
  const target = await sendToStorage(
    file,
    PROOF_MAX_BYTES,
    (sizeBytes) =>
      api.post<ProofUploadResponse>(`/v1/me/invoices/${invoiceId}/proofs/upload-url`, {
        fileName: file.fileName,
        contentType: file.contentType,
        sizeBytes,
      }),
    onProgress,
  );
  return api.post<InvoiceView>(`/v1/me/invoices/${invoiceId}/proofs/${target.proofId}/confirm`);
};
