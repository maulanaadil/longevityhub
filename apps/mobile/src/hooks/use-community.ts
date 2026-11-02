import type {
  AssignParticipantsRequest,
  CommunityCandidate,
  CommunityEventView,
  CreateCommunityEventRequest,
} from "@repo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

export const useCommunityEvents = () =>
  useQuery({
    queryKey: keys.communityEvents,
    queryFn: () =>
      api.get<{ items: CommunityEventView[] }>("/v1/community-events").then((r) => r.items),
  });

export const useCommunityEvent = (eventId: string) =>
  useQuery({
    queryKey: keys.communityEvent(eventId),
    queryFn: () => api.get<CommunityEventView>(`/v1/community-events/${eventId}`),
  });

export const useCommunityCandidates = (eventId: string) =>
  useQuery({
    queryKey: keys.communityCandidates(eventId),
    queryFn: () =>
      api.get<{ items: CommunityCandidate[] }>(`/v1/community-events/${eventId}/candidates`).then((r) => r.items),
  });

export const useMyCommunityEvents = (enabled = true) =>
  useQuery({
    queryKey: keys.myCommunityEvents,
    queryFn: () => api.get<{ items: CommunityEventView[] }>("/v1/me/community-events").then((r) => r.items),
    enabled,
  });

export const createCommunityEvents = (body: CreateCommunityEventRequest) =>
  api.post<{ items: CommunityEventView[] }>("/v1/community-events", body);

export const assignParticipants = (eventId: string, body: AssignParticipantsRequest) =>
  api.post<CommunityEventView>(`/v1/community-events/${eventId}/participants`, body);

export const removeParticipant = (eventId: string, profileId: string) =>
  api.del<CommunityEventView>(`/v1/community-events/${eventId}/participants/${profileId}`);

export const cancelCommunityEvent = (eventId: string) =>
  api.post<CommunityEventView>(`/v1/community-events/${eventId}/cancel`);

export const useCommunityCache = () => {
  const client = useQueryClient();
  return (view?: CommunityEventView) => {
    if (view) client.setQueryData(keys.communityEvent(view.eventId), view);
    client.invalidateQueries({ queryKey: keys.communityEvents });
  };
};
