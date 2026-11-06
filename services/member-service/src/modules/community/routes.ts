import { createRoute } from "@hono/zod-openapi";
import {
  CommunityEventListQuery,
  CommunityEventListResponse,
  CommunityEventView,
  CommunityImageUploadRequest,
  CommunityImageUploadResponse,
  CreateCommunityEventRequest,
  RecordAttendanceRequest,
  UpdateCommunityEventRequest,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import { EventParam, memberOnly, schedulers } from "../../shared/http";

export const listEvents = createRoute({
  method: "get",
  path: "/v1/community-events",
  tags: ["community"],
  security: bearerSecurity,
  middleware: [schedulers],
  request: { query: CommunityEventListQuery },
  responses: {
    200: jsonContent(CommunityEventListResponse),
    ...errorResponses,
  },
});

export const createEvents = createRoute({
  method: "post",
  path: "/v1/community-events",
  tags: ["community"],
  security: bearerSecurity,
  middleware: [schedulers],
  summary:
    "Health Coach or Admin Hub sets the weekly sesi komunitas (2 jam: 1 jam edukasi, 1 jam latihan); every member with a running program joins",
  request: jsonBody(CreateCommunityEventRequest),
  responses: {
    201: jsonContent(CommunityEventListResponse),
    ...errorResponses,
  },
});

export const createImageUpload = createRoute({
  method: "post",
  path: "/v1/community-events/images/upload-url",
  tags: ["community"],
  security: bearerSecurity,
  middleware: [schedulers],
  summary: "Short-lived URL to upload a photo for a sesi komunitas",
  request: jsonBody(CommunityImageUploadRequest),
  responses: {
    201: jsonContent(CommunityImageUploadResponse),
    ...errorResponses,
  },
});

export const updateEvent = createRoute({
  method: "patch",
  path: "/v1/community-events/{eventId}",
  tags: ["community"],
  security: bearerSecurity,
  middleware: [schedulers],
  summary:
    "Edits a sesi komunitas that has not started; every enrolled member is notified",
  request: { params: EventParam, ...jsonBody(UpdateCommunityEventRequest) },
  responses: { 200: jsonContent(CommunityEventView), ...errorResponses },
});

export const eventDetail = createRoute({
  method: "get",
  path: "/v1/community-events/{eventId}",
  tags: ["community"],
  security: bearerSecurity,
  middleware: [schedulers],
  request: { params: EventParam },
  responses: { 200: jsonContent(CommunityEventView), ...errorResponses },
});

export const cancelEvent = createRoute({
  method: "post",
  path: "/v1/community-events/{eventId}/cancel",
  tags: ["community"],
  security: bearerSecurity,
  middleware: [schedulers],
  request: { params: EventParam },
  responses: { 200: jsonContent(CommunityEventView), ...errorResponses },
});

export const recordAttendance = createRoute({
  method: "put",
  path: "/v1/community-events/{eventId}/attendance",
  tags: ["community"],
  security: bearerSecurity,
  middleware: [schedulers],
  summary:
    "Health Coach records attendance on the session day; Admin Hub may correct it later",
  request: { params: EventParam, ...jsonBody(RecordAttendanceRequest) },
  responses: { 200: jsonContent(CommunityEventView), ...errorResponses },
});

export const myEvents = createRoute({
  method: "get",
  path: "/v1/me/community-events",
  tags: ["community"],
  security: bearerSecurity,
  middleware: [memberOnly],
  responses: {
    200: jsonContent(CommunityEventListResponse),
    ...errorResponses,
  },
});
