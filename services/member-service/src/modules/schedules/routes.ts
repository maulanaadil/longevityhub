import { createRoute } from "@hono/zod-openapi";
import {
  BookScreeningVisitRequest,
  CreateScheduleRequest,
  MyScheduleResponse,
  PendingBaselineResponse,
  ScheduleListQuery,
  ScheduleListResponse,
  ScheduleView,
  ScreeningVisitOptions,
  ScreeningVisitOptionsQuery,
  UpdateScheduleRequest,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import { ScheduleParam, memberOnly, schedulers } from "../../shared/http";

export const pendingBaselines = createRoute({
  method: "get",
  path: "/v1/schedules/pending-baseline",
  tags: ["schedules"],
  security: bearerSecurity,
  middleware: [schedulers],
  summary:
    "Active members without a baseline yet, with the 3-business-day due date",
  responses: {
    200: jsonContent(PendingBaselineResponse),
    ...errorResponses,
  },
});

export const listSchedules = createRoute({
  method: "get",
  path: "/v1/schedules",
  tags: ["schedules"],
  security: bearerSecurity,
  middleware: [schedulers],
  request: { query: ScheduleListQuery },
  responses: { 200: jsonContent(ScheduleListResponse), ...errorResponses },
});

export const createSchedule = createRoute({
  method: "post",
  path: "/v1/schedules",
  tags: ["schedules"],
  security: bearerSecurity,
  middleware: [schedulers],
  summary: "Schedule a baseline, monitoring, onboarding or consultation",
  request: jsonBody(CreateScheduleRequest),
  responses: { 201: jsonContent(ScheduleView), ...errorResponses },
});

export const updateSchedule = createRoute({
  method: "patch",
  path: "/v1/schedules/{scheduleId}",
  tags: ["schedules"],
  security: bearerSecurity,
  middleware: [schedulers],
  summary: "Reschedule, complete or cancel (only while TERJADWAL)",
  request: { params: ScheduleParam, ...jsonBody(UpdateScheduleRequest) },
  responses: { 200: jsonContent(ScheduleView), ...errorResponses },
});

export const mySchedules = createRoute({
  method: "get",
  path: "/v1/me/schedules",
  tags: ["schedules"],
  security: bearerSecurity,
  middleware: [memberOnly],
  responses: { 200: jsonContent(MyScheduleResponse), ...errorResponses },
});

export const screeningVisitOptions = createRoute({
  method: "get",
  path: "/v1/me/screening/visit-options",
  tags: ["schedules"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "Days, free times and doctors for the member's skrining visit",
  request: { query: ScreeningVisitOptionsQuery },
  responses: {
    200: jsonContent(ScreeningVisitOptions),
    ...errorResponses,
  },
});

export const bookScreeningVisit = createRoute({
  method: "put",
  path: "/v1/me/screening/visit",
  tags: ["schedules"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "Member books the skrining visit, or moves the one already booked",
  request: jsonBody(BookScreeningVisitRequest),
  responses: { 200: jsonContent(ScheduleView), ...errorResponses },
});
