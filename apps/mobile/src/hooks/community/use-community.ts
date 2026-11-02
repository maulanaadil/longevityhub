import type {
  CommunityEventView,
  CreateCommunityEventRequest,
  RecordAttendanceRequest,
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

export const useMyCommunityEvents = (enabled = true) =>
  useQuery({
    queryKey: keys.myCommunityEvents,
    queryFn: () => api.get<{ items: CommunityEventView[] }>("/v1/me/community-events").then((r) => r.items),
    enabled,
  });

export const createCommunityEvents = (body: CreateCommunityEventRequest) =>
  api.post<{ items: CommunityEventView[] }>("/v1/community-events", body);

export const recordAttendance = (eventId: string, body: RecordAttendanceRequest) =>
  api.put<CommunityEventView>(`/v1/community-events/${eventId}/attendance`, body);

export const cancelCommunityEvent = (eventId: string) =>
  api.post<CommunityEventView>(`/v1/community-events/${eventId}/cancel`);

export const useCommunityCache = () => {
  const client = useQueryClient();
  return (view?: CommunityEventView) => {
    if (view) client.setQueryData(keys.communityEvent(view.eventId), view);
    client.invalidateQueries({ queryKey: keys.communityEvents });
  };
};
