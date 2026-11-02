import type {
  ProfileView,
  RegistrationQueueQuery,
  RegistrationQueueResponse,
  RejectRequest,
  VerifyRegistrationRequest,
} from "@repo/contracts";

import { data, http } from "@/config/http";

export const verification = {
  list: (params: Partial<RegistrationQueueQuery>) =>
    data(http.get<RegistrationQueueResponse>("/v1/registrations", { params })),
  get: (profileId: string) => data(http.get<ProfileView>(`/v1/registrations/${profileId}`)),
  verify: (profileId: string, body: VerifyRegistrationRequest) =>
    data(http.post<ProfileView>(`/v1/registrations/${profileId}/verify`, body)),
  reject: (profileId: string, body: RejectRequest) =>
    data(http.post<ProfileView>(`/v1/registrations/${profileId}/reject`, body)),
};
