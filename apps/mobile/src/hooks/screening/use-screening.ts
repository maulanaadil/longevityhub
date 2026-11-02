import type {
  HealthStatus,
  ScreeningDetailView,
  ScreeningQueueFilter,
  ScreeningQueueItem,
  ScreeningQueueSort,
  ScreeningStatus,
} from "@repo/contracts";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

type Page = { items: ScreeningQueueItem[]; nextCursor: string | null };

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
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ status, limit: "30" });
      if (search.q) params.set("q", search.q);
      if (search.filter) params.set("filter", search.filter);
      if (search.healthStatus) params.set("healthStatus", search.healthStatus);
      if (search.sort) params.set("sort", search.sort);
      if (pageParam) params.set("cursor", pageParam);
      return api.get<Page>(`/v1/screenings?${params}`);
    },
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const useScreeningDetail = (screeningId: string) =>
  useQuery({
    queryKey: keys.screeningDetail(screeningId),
    queryFn: () => api.get<ScreeningDetailView>(`/v1/screenings/${screeningId}`),
  });

export const useScreeningCache = () => {
  const client = useQueryClient();
  return (view: ScreeningDetailView) => {
    client.setQueryData(keys.screeningDetail(view.screeningId), view);
    client.invalidateQueries({ queryKey: [...keys.screenings, "queue"] });
  };
};
