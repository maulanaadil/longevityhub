import type { ScreeningDetailView, ScreeningQueueItem, ScreeningStatus } from "@repo/contracts";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

type Page = { items: ScreeningQueueItem[]; nextCursor: string | null };

export const useScreeningQueue = (status: ScreeningStatus) =>
  useInfiniteQuery({
    queryKey: keys.screeningQueue(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ status, limit: "30" });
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
    client.invalidateQueries({ queryKey: keys.registrationDetail(view.profile.profileId) });
  };
};
