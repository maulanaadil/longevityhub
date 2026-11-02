import { createRoute } from "@hono/zod-openapi";
import {
  BookCoachingRequest,
  CoachingOptions,
  ScheduleView,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import { memberOnly } from "../../shared/http";

export const coachingOptions = createRoute({
  method: "get",
  path: "/v1/me/coaching/options",
  tags: ["coaching"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary:
    "Program weeks, the booked session per week and the coach's free 15-minute slots",
  responses: { 200: jsonContent(CoachingOptions), ...errorResponses },
});

export const bookCoaching = createRoute({
  method: "put",
  path: "/v1/me/coaching/session",
  tags: ["coaching"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary:
    "Book the week's 1:1 coaching (15 min), or move it while it is not done",
  request: jsonBody(BookCoachingRequest),
  responses: { 200: jsonContent(ScheduleView), ...errorResponses },
});
