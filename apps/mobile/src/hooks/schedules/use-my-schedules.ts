import type { BookScreeningVisitRequest, ScheduleView, ScreeningVisitOptions } from "@repo/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

export const useMySchedules = () =>
  useQuery({
    queryKey: keys.mySchedules,
    queryFn: () => api.get<{ items: ScheduleView[] }>("/v1/me/schedules").then((r) => r.items),
  });

export const useScreeningVisitOptions = (doctorUserId?: string) =>
  useQuery({
    queryKey: keys.screeningVisit(doctorUserId),
    queryFn: () =>
      api.get<ScreeningVisitOptions>(
        `/v1/me/screening/visit-options${doctorUserId ? `?doctorUserId=${doctorUserId}` : ""}`,
      ),
    placeholderData: keepPreviousData,
  });

export const bookScreeningVisit = (body: BookScreeningVisitRequest) =>
  api.put<ScheduleView>("/v1/me/screening/visit", body);
