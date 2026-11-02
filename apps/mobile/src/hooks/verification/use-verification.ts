import type { ProfileView, RegistrationStatus } from "@repo/contracts";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useRegistrationQueue = (status?: RegistrationStatus) =>
  useInfiniteQuery({
    queryKey: keys.registrationQueue(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      api.member.v1.verification.list({ status, limit: 30, cursor: pageParam ?? undefined }),
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const useRegistrationDetail = (profileId: string, enabled = true) =>
  useQuery({
    queryKey: keys.registrationDetail(profileId),
    queryFn: () => api.member.v1.verification.get(profileId),
    enabled,
  });

export const useVerificationCache = () => {
  const client = useQueryClient();
  return (view: ProfileView) => {
    client.setQueryData(keys.registrationDetail(view.profileId), view);
    client.invalidateQueries({ queryKey: [...keys.registrations, "queue"] });
    client.invalidateQueries({ queryKey: keys.screenings });
  };
};
