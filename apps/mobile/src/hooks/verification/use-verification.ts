import type { ProfileView, RegistrationQueueItem, RegistrationStatus } from "@repo/contracts";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

type Page = { items: RegistrationQueueItem[]; nextCursor: string | null };

export const useRegistrationQueue = (status?: RegistrationStatus) =>
  useInfiniteQuery({
    queryKey: keys.registrationQueue(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ ...(status ? { status } : {}), limit: "30" });
      if (pageParam) params.set("cursor", pageParam);
      return api.get<Page>(`/v1/registrations?${params}`);
    },
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const useRegistrationDetail = (profileId: string, enabled = true) =>
  useQuery({
    queryKey: keys.registrationDetail(profileId),
    queryFn: () => api.get<ProfileView>(`/v1/registrations/${profileId}`),
    enabled,
  });

/** Verify and reject return the fresh profile; verification also opens a screening. */
export const useVerificationCache = () => {
  const client = useQueryClient();
  return (view: ProfileView) => {
    client.setQueryData(keys.registrationDetail(view.profileId), view);
    client.invalidateQueries({ queryKey: [...keys.registrations, "queue"] });
    client.invalidateQueries({ queryKey: keys.screenings });
  };
};
