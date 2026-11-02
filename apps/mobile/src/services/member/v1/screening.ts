import type {
  DecideScreeningRequest,
  HealthInfoRequest,
  ScreeningDetailView,
  ScreeningQueueQuery,
  ScreeningQueueResponse,
  ScreeningView,
} from "@repo/contracts";

import { data, http } from "@/config/http";

export const screening = {
  submitHealthInfo: (body: HealthInfoRequest) => data(http.put<ScreeningView>("/v1/me/screening/health-info", body)),
  list: (params: Partial<ScreeningQueueQuery>) => data(http.get<ScreeningQueueResponse>("/v1/screenings", { params })),
  get: (screeningId: string) => data(http.get<ScreeningDetailView>(`/v1/screenings/${screeningId}`)),
  decide: (screeningId: string, body: DecideScreeningRequest) =>
    data(http.post<ScreeningDetailView>(`/v1/screenings/${screeningId}/decision`, body)),
};
