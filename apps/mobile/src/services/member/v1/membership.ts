import type {
  CoachListResponse,
  CompleteOnboardingRequest,
  PassportDataRequest,
  ProfileView,
} from "@repo/contracts";

import { data, http } from "@/config/http";

export const membership = {
  savePassportData: (body: PassportDataRequest) => data(http.put<ProfileView>("/v1/me/passport-data", body)),
  completeOnboarding: (body: CompleteOnboardingRequest) => data(http.post<ProfileView>("/v1/me/onboarding", body)),
  coaches: (hubId: string) => data(http.get<CoachListResponse>("/v1/coaches", { params: { hubId } })),
  doctors: (hubId: string) => data(http.get<CoachListResponse>("/v1/doctors", { params: { hubId } })),
};
