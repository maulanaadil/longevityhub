import {
  ERROR_TITLES,
  type CreateScheduleRequest,
  type PendingBaselineItem,
  type ScheduleStatus,
  type ScheduleView,
  type UpdateScheduleRequest,
} from "@repo/contracts";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";

import { api, ApiError } from "@/lib/api";
import { keys } from "@/lib/query";

type Page = { items: ScheduleView[]; nextCursor: string | null };

export const useScheduleQueue = (status: ScheduleStatus, profileId?: string) =>
  useInfiniteQuery({
    queryKey: keys.scheduleQueue(status, profileId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ status, limit: "30" });
      if (profileId) params.set("profileId", profileId);
      if (pageParam) params.set("cursor", pageParam);
      return api.get<Page>(`/v1/schedules?${params}`);
    },
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const usePendingBaseline = () =>
  useQuery({
    queryKey: keys.pendingBaseline,
    queryFn: () => api.get<{ items: PendingBaselineItem[] }>("/v1/schedules/pending-baseline").then((r) => r.items),
  });

const findCached = (client: QueryClient, scheduleId: string) => {
  for (const [, data] of client.getQueriesData<InfiniteData<Page>>({ queryKey: [...keys.schedules, "queue"] })) {
    const found = data?.pages.flatMap((p) => p.items).find((s) => s.scheduleId === scheduleId);
    if (found) return found;
  }
  return undefined;
};

/** The API has no single-schedule read; the detail comes from the lists that opened it. */
export const useSchedule = (scheduleId: string) => {
  const client = useQueryClient();
  return useQuery({
    queryKey: keys.scheduleDetail(scheduleId),
    queryFn: () => {
      const found = findCached(client, scheduleId);
      if (!found) throw new ApiError(404, "SCHEDULE_NOT_FOUND", ERROR_TITLES.SCHEDULE_NOT_FOUND);
      return found;
    },
    staleTime: Infinity,
  });
};

export const useScheduleCache = () => {
  const client = useQueryClient();
  return {
    seed: (view: ScheduleView) => client.setQueryData(keys.scheduleDetail(view.scheduleId), view),
    update: (view: ScheduleView) => {
      client.setQueryData(keys.scheduleDetail(view.scheduleId), view);
      client.invalidateQueries({ queryKey: [...keys.schedules, "queue"] });
      client.invalidateQueries({ queryKey: keys.pendingBaseline });
    },
  };
};

export const createSchedule = (body: CreateScheduleRequest) => api.post<ScheduleView>("/v1/schedules", body);

export const updateSchedule = (scheduleId: string, body: UpdateScheduleRequest) =>
  api.patch<ScheduleView>(`/v1/schedules/${scheduleId}`, body);
