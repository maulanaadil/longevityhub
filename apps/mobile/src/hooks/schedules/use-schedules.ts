import { ERROR_TITLES, type ScheduleListResponse, type ScheduleStatus, type ScheduleView } from "@repo/contracts";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";

import { ApiError } from "@/config/http";
import { keys } from "@/lib/query";
import { api } from "@/services";

export const useScheduleQueue = (status: ScheduleStatus, profileId?: string) =>
  useInfiniteQuery({
    queryKey: keys.scheduleQueue(status, profileId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      api.member.v1.schedules.list({ status, profileId, limit: 30, cursor: pageParam ?? undefined }),
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const usePendingBaseline = () =>
  useQuery({
    queryKey: keys.pendingBaseline,
    queryFn: () => api.member.v1.schedules.pendingBaseline().then((r) => r.items),
  });

const findCached = (client: QueryClient, scheduleId: string) => {
  for (const [, data] of client.getQueriesData<InfiniteData<ScheduleListResponse>>({ queryKey: [...keys.schedules, "queue"] })) {
    const found = data?.pages.flatMap((p) => p.items).find((s) => s.scheduleId === scheduleId);
    if (found) return found;
  }
  return undefined;
};

export const useCachedSchedule = (scheduleId: string) => {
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
