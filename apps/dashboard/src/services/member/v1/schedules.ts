import type {
  CreateScheduleRequest,
  PendingBaselineResponse,
  ScheduleListQuery,
  ScheduleListResponse,
  ScheduleView,
  UpdateScheduleRequest,
} from "@repo/contracts";

import { http } from "@/config/http";

export const schedules = {
  list: (params: Partial<ScheduleListQuery>) =>
    http.get<ScheduleListResponse>("/v1/schedules", { params }),
  pendingBaseline: () =>
    http.get<PendingBaselineResponse>("/v1/schedules/pending-baseline"),
  create: (body: CreateScheduleRequest) =>
    http.post<ScheduleView>("/v1/schedules", body),
  update: (scheduleId: string, body: UpdateScheduleRequest) =>
    http.patch<ScheduleView>(`/v1/schedules/${scheduleId}`, body),
};
