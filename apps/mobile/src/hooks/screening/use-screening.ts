import type {
  HealthStatus,
  ScreeningDetailView,
  ScreeningQueueFilter,
  ScreeningQueueSort,
  ScreeningStatus,
} from "@repo/contracts";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export type ScreeningSearch = {
  q?: string;
  filter?: ScreeningQueueFilter;
  healthStatus?: HealthStatus;
  sort?: ScreeningQueueSort;
};

export const useScreeningQueue = (status: ScreeningStatus, search: ScreeningSearch = {}) =>
  useInfiniteQuery({
    queryKey: keys.screeningQueue(status, search),
    initialPageParam: null as string | null,
    placeholderData: keepPreviousData,
    queryFn: ({ pageParam }) =>
      api.member.v1.screening.list({ status, ...search, limit: 30, cursor: pageParam ?? undefined }),
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const useScreeningDetail = (screeningId: string) =>
  useQuery({
    queryKey: keys.screeningDetail(screeningId),
    queryFn: () => api.member.v1.screening.get(screeningId),
  });

export const useScreeningCache = () => {
  const client = useQueryClient();
  return (view: ScreeningDetailView) => {
    client.setQueryData(keys.screeningDetail(view.screeningId), view);
    client.invalidateQueries({ queryKey: [...keys.screenings, "queue"] });
  };
};
