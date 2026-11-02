import type {
  BookScreeningVisitRequest,
  CreateScheduleRequest,
  MyScheduleResponse,
  PendingBaselineResponse,
  ScheduleListQuery,
  ScheduleListResponse,
  ScheduleView,
  ScreeningVisitOptions,
  ScreeningVisitOptionsQuery,
  UpdateScheduleRequest,
} from "@repo/contracts";

import { data, http } from "@/config/http";

export const schedules = {
  mine: () => data(http.get<MyScheduleResponse>("/v1/me/schedules")),
  screeningVisitOptions: (params: ScreeningVisitOptionsQuery) =>
    data(http.get<ScreeningVisitOptions>("/v1/me/screening/visit-options", { params })),
  bookScreeningVisit: (body: BookScreeningVisitRequest) =>
    data(http.put<ScheduleView>("/v1/me/screening/visit", body)),
  list: (params: Partial<ScheduleListQuery>) => data(http.get<ScheduleListResponse>("/v1/schedules", { params })),
  pendingBaseline: () => data(http.get<PendingBaselineResponse>("/v1/schedules/pending-baseline")),
  create: (body: CreateScheduleRequest) => data(http.post<ScheduleView>("/v1/schedules", body)),
  update: (scheduleId: string, body: UpdateScheduleRequest) =>
    data(http.patch<ScheduleView>(`/v1/schedules/${scheduleId}`, body)),
};
