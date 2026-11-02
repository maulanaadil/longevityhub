import type { ProfileView, SubmitAgreementsRequest } from "@repo/contracts";

import { data, http } from "@/config/http";

export const agreements = {
  submit: (body: SubmitAgreementsRequest) => data(http.post<ProfileView>("/v1/me/agreements", body)),
};
