import type {
  DocumentUploadRequest,
  DocumentUploadResponse,
  ProfileView,
  RegisterProfileRequest,
} from "@repo/contracts";

import { data, http } from "@/config/http";

export const registration = {
  get: () => data(http.get<ProfileView>("/v1/me/registration")),
  register: (body: RegisterProfileRequest, opts: { accessToken?: string } = {}) =>
    data(http.post<ProfileView>("/v1/me/registration", body, opts)),
  reapply: () => data(http.post<ProfileView>("/v1/me/registration/reapply", {})),
  requestDocumentUpload: (body: DocumentUploadRequest) =>
    data(http.post<DocumentUploadResponse>("/v1/me/registration/documents/upload-url", body)),
  confirmDocument: (documentId: string) =>
    data(http.post<ProfileView>(`/v1/me/registration/documents/${documentId}/confirm`, {})),
};
