import { createRoute } from "@hono/zod-openapi";
import {
  DecideScreeningRequest,
  HealthInfoRequest,
  ScreeningDetailView,
  ScreeningQueueQuery,
  ScreeningQueueResponse,
  ScreeningView,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import { ScreeningParam, doctors, memberOnly } from "../../shared/http";

export const submitHealthInfo = createRoute({
  method: "put",
  path: "/v1/me/screening/health-info",
  tags: ["screening"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "Member's initial health information for the first screening",
  request: jsonBody(HealthInfoRequest),
  responses: { 200: jsonContent(ScreeningView), ...errorResponses },
});

export const listScreenings = createRoute({
  method: "get",
  path: "/v1/screenings",
  tags: ["screening"],
  security: bearerSecurity,
  middleware: [doctors],
  summary: "First-screening queue (earliest due date first)",
  request: { query: ScreeningQueueQuery },
  responses: {
    200: jsonContent(ScreeningQueueResponse),
    ...errorResponses,
  },
});

export const getScreening = createRoute({
  method: "get",
  path: "/v1/screenings/{screeningId}",
  tags: ["screening"],
  security: bearerSecurity,
  middleware: [doctors],
  request: { params: ScreeningParam },
  responses: { 200: jsonContent(ScreeningDetailView), ...errorResponses },
});

export const decide = createRoute({
  method: "post",
  path: "/v1/screenings/{screeningId}/decision",
  tags: ["screening"],
  security: bearerSecurity,
  middleware: [doctors],
  request: { params: ScreeningParam, ...jsonBody(DecideScreeningRequest) },
  responses: { 200: jsonContent(ScreeningDetailView), ...errorResponses },
});
