import type {
  ProfileView,
  RegistrationQueueQuery,
  RegistrationQueueResponse,
  RejectRequest,
  VerifyRegistrationRequest,
} from "@repo/contracts";

import { http } from "@/config/http";

export const verification = {
  list: (params: Partial<RegistrationQueueQuery>) =>
    http.get<RegistrationQueueResponse>("/v1/registrations", { params }),
  get: (profileId: string) =>
    http.get<ProfileView>(`/v1/registrations/${profileId}`),
  verify: (profileId: string, body: VerifyRegistrationRequest) =>
    http.post<ProfileView>(`/v1/registrations/${profileId}/verify`, body),
  reject: (profileId: string, body: RejectRequest) =>
    http.post<ProfileView>(`/v1/registrations/${profileId}/reject`, body),
};
