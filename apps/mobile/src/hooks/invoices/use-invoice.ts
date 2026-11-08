import { PROOF_MAX_BYTES, type InvoiceView, type ProfileView } from "@repo/contracts";
import { useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

import { keys } from "@/lib/query";
import { sendToStorage, type PickedFile, type UploadProgress } from "@/lib/upload";
import { api } from "@/services";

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

export type PickedProof = PickedFile & { contentType: "image/jpeg" | "image/png" };

export const uploadProof = async (invoiceId: string, file: PickedProof, onProgress: (progress: UploadProgress) => void) => {
  const target = await sendToStorage(
    file,
    PROOF_MAX_BYTES,
    (sizeBytes) =>
      api.member.v1.invoices.requestProofUpload(invoiceId, {
        fileName: file.fileName,
        contentType: file.contentType,
        sizeBytes,
      }),
    onProgress,
  );
  return api.member.v1.invoices.confirmProof(invoiceId, target.proofId);
};

/** Resolves once the Snap page closes; whether it was paid is always read back from the server. */
export const openCheckout = async (invoiceId: string) => {
  const checkout = await api.member.v1.invoices.pay(invoiceId);
  await WebBrowser.openAuthSessionAsync(checkout.redirectUrl, Linking.createURL("invoice"), {
    preferEphemeralSession: true,
  });
};
