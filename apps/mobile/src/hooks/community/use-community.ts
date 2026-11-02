import type { CommunityEventView } from "@repo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useCommunityEvents = () =>
  useQuery({
    queryKey: keys.communityEvents,
    queryFn: () => api.member.v1.community.list().then((r) => r.items),
  });

export const useCommunityEvent = (eventId: string) =>
  useQuery({
    queryKey: keys.communityEvent(eventId),
    queryFn: () => api.member.v1.community.get(eventId),
  });

export const useMyCommunityEvents = (enabled = true) =>
  useQuery({
    queryKey: keys.myCommunityEvents,
    queryFn: () => api.member.v1.community.mine().then((r) => r.items),
    enabled,
  });

export const useCommunityCache = () => {
  const client = useQueryClient();
  return (view?: CommunityEventView) => {
    if (view) client.setQueryData(keys.communityEvent(view.eventId), view);
    client.invalidateQueries({ queryKey: keys.communityEvents });
  };
};
