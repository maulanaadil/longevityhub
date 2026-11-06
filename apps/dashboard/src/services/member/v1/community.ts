import type {
  CommunityEventListQuery,
  CommunityEventListResponse,
  CommunityEventView,
  CommunityImageUploadRequest,
  CommunityImageUploadResponse,
  CreateCommunityEventRequest,
  UpdateCommunityEventRequest,
} from "@repo/contracts";

import { http } from "@/config/http";

export const community = {
  list: (params: CommunityEventListQuery) =>
    http.get<CommunityEventListResponse>("/v1/community-events", { params }),
  get: (eventId: string) =>
    http.get<CommunityEventView>(`/v1/community-events/${eventId}`),
  create: (body: CreateCommunityEventRequest) =>
    http.post<CommunityEventListResponse>("/v1/community-events", body),
  update: (eventId: string, body: UpdateCommunityEventRequest) =>
    http.patch<CommunityEventView>(`/v1/community-events/${eventId}`, body),
  imageUploadUrl: (body: CommunityImageUploadRequest) =>
    http.post<CommunityImageUploadResponse>(
      "/v1/community-events/images/upload-url",
      body,
    ),
};
