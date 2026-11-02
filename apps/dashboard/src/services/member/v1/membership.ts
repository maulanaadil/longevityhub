import type { CoachListResponse, PassportPrintView } from "@repo/contracts";

import { http } from "@/config/http";

export const membership = {
  coaches: (hubId: string) =>
    http.get<CoachListResponse>("/v1/coaches", { params: { hubId } }),
  doctors: (hubId: string) =>
    http.get<CoachListResponse>("/v1/doctors", { params: { hubId } }),
  passportForPrint: (passportId: string) =>
    http.get<PassportPrintView>(`/v1/passports/${passportId}`),
};
