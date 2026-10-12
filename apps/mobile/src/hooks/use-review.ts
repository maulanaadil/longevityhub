import { RegistrationQueueItem, StaffRegistrationView } from "@repo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

export type QueueItem = z.infer<typeof RegistrationQueueItem>;
export type StaffView = z.infer<typeof StaffRegistrationView>;

export const useQueue = () =>
  useQuery({
    queryKey: keys.queue,
    queryFn: () => api.get<{ items: QueueItem[] }>("/v1/registrations?status=MENUNGGU_REVIEW&limit=50").then((r) => r.items),
  });

export const useReview = (profileId: string) =>
  useQuery({
    queryKey: keys.review(profileId),
    queryFn: () => api.get<StaffView>(`/v1/registrations/${profileId}`),
  });

/** Every review action returns the fresh staff view; keep the cache and the queue in sync. */
export const useReviewCache = () => {
  const client = useQueryClient();
  return (view: StaffView) => {
    client.setQueryData(keys.review(view.profileId), view);
    client.invalidateQueries({ queryKey: keys.queue });
  };
};
