import { DOCUMENT_MAX_BYTES, type DocumentUploadRequest, type ProfileView } from "@repo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/config/http";
import { keys } from "@/lib/query";
import { sendToStorage, type PickedFile, type UploadProgress } from "@/lib/upload";
import { api } from "@/services";

export const useRegistration = () =>
  useQuery({
    queryKey: keys.registration,
    queryFn: async () => {
      try {
        return await api.member.v1.registration.get();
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

type DocumentKind = DocumentUploadRequest extends infer R
  ? R extends DocumentUploadRequest
    ? Pick<R, "type" | "contentType">
    : never
  : never;

export type PickedDocument = PickedFile & DocumentKind;

const uploadRequest = (file: PickedDocument, sizeBytes: number): DocumentUploadRequest =>
  file.type === "VIDEO_MOTIVASI"
    ? { type: file.type, contentType: file.contentType, fileName: file.fileName, sizeBytes }
    : { type: file.type, contentType: file.contentType, fileName: file.fileName, sizeBytes };

export const uploadDocument = async (file: PickedDocument, onProgress: (progress: UploadProgress) => void) => {
  const target = await sendToStorage(
    file,
    DOCUMENT_MAX_BYTES[file.type],
    (sizeBytes) => api.member.v1.registration.requestDocumentUpload(uploadRequest(file, sizeBytes)),
    onProgress,
  );
  return api.member.v1.registration.confirmDocument(target.documentId);
};
