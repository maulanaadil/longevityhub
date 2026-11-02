import type {
  CommunityEventListResponse,
  CommunityEventView,
  CreateCommunityEventRequest,
  RecordAttendanceRequest,
} from "@repo/contracts";

import { data, http } from "@/config/http";

export const community = {
  list: () => data(http.get<CommunityEventListResponse>("/v1/community-events")),
  get: (eventId: string) => data(http.get<CommunityEventView>(`/v1/community-events/${eventId}`)),
  mine: () => data(http.get<CommunityEventListResponse>("/v1/me/community-events")),
  create: (body: CreateCommunityEventRequest) =>
    data(http.post<CommunityEventListResponse>("/v1/community-events", body)),
  recordAttendance: (eventId: string, body: RecordAttendanceRequest) =>
    data(http.put<CommunityEventView>(`/v1/community-events/${eventId}/attendance`, body)),
  cancel: (eventId: string) => data(http.post<CommunityEventView>(`/v1/community-events/${eventId}/cancel`, {})),
};
