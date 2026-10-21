import {
  DOCUMENT_MAX_BYTES,
  type DocumentUploadRequest,
  type DocumentUploadResponse,
  type HubView,
  type ProfileView,
} from "@repo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError } from "@/lib/api";
import { keys } from "@/lib/query";
import { sendToStorage, type PickedFile, type UploadProgress } from "@/lib/upload";

/** `null` means the member signed up but has not submitted the profile yet. */
export const useRegistration = () =>
  useQuery({
    queryKey: keys.registration,
    queryFn: async () => {
      try {
        return await api.get<ProfileView>("/v1/me/registration");
      } catch (error) {
        if (error instanceof ApiError && error.code === "REGISTRATION_NOT_FOUND") return null;
        throw error;
      }
    },
  });

export const useSetRegistration = () => {
  const client = useQueryClient();
  return (view: ProfileView) => client.setQueryData(keys.registration, view);
};

export const useHubs = () =>
  useQuery({
    queryKey: keys.hubs,
    queryFn: () => api.public<{ items: HubView[] }>("/v1/hubs").then((r) => r.items),
    staleTime: 10 * 60_000,
  });

export const reapply = () => api.post<ProfileView>("/v1/me/registration/reapply");

export type PickedDocument = PickedFile & Pick<DocumentUploadRequest, "type" | "contentType">;

export const uploadDocument = async (file: PickedDocument, onProgress: (progress: UploadProgress) => void) => {
  const target = await sendToStorage(
    file,
    DOCUMENT_MAX_BYTES[file.type],
    (sizeBytes) =>
      api.post<DocumentUploadResponse>("/v1/me/registration/documents/upload-url", {
        type: file.type,
        fileName: file.fileName,
        contentType: file.contentType,
        sizeBytes,
      }),
    onProgress,
  );
  return api.post<ProfileView>(`/v1/me/registration/documents/${target.documentId}/confirm`);
};
