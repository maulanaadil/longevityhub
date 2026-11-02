import { createRoute } from "@hono/zod-openapi";
import {
  ChooseCoachRequest,
  ImplementationRequest,
  ProfileView,
  ProgramCoachOptions,
  ProgramContent,
  ProgramDecisionRequest,
  ProgramDetailView,
  ProgramQueueQuery,
  ProgramQueueResponse,
  ProgramView,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import {
  ProgramParam,
  doctors,
  hubAdmins,
  memberOnly,
  programStaff,
} from "../../shared/http";

export const myProgram = createRoute({
  method: "get",
  path: "/v1/me/program",
  tags: ["program"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "The member's Order program with every version the doctor sent",
  responses: { 200: jsonContent(ProgramView), ...errorResponses },
});

export const decideProgram = createRoute({
  method: "post",
  path: "/v1/me/program/decision",
  tags: ["program"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary:
    "Approve the latest program, or reject it with a reason so the doctor revises it",
  request: jsonBody(ProgramDecisionRequest),
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});

export const coachOptions = createRoute({
  method: "get",
  path: "/v1/me/program/coaches",
  tags: ["program"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "Health Coaches of the member's hub to choose from (names only)",
  responses: { 200: jsonContent(ProgramCoachOptions), ...errorResponses },
});

export const chooseCoach = createRoute({
  method: "put",
  path: "/v1/me/program/coach",
  tags: ["program"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary:
    "The member chooses a Health Coach after approving the program; changeable until scheduled",
  request: jsonBody(ChooseCoachRequest),
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});

export const listPrograms = createRoute({
  method: "get",
  path: "/v1/programs",
  tags: ["program"],
  security: bearerSecurity,
  middleware: [programStaff],
  summary:
    "Order program queue: doctors see new orders and revisions, Admin Hub sees members waiting for a schedule",
  request: { query: ProgramQueueQuery },
  responses: { 200: jsonContent(ProgramQueueResponse), ...errorResponses },
});

export const programDetail = createRoute({
  method: "get",
  path: "/v1/programs/{programId}",
  tags: ["program"],
  security: bearerSecurity,
  middleware: [programStaff],
  request: { params: ProgramParam },
  responses: { 200: jsonContent(ProgramDetailView), ...errorResponses },
});

export const submitVersion = createRoute({
  method: "post",
  path: "/v1/programs/{programId}/versions",
  tags: ["program"],
  security: bearerSecurity,
  middleware: [doctors],
  summary:
    "Send the program (3–5 latihan, pola makan, nutrisi khusus) to the member for approval",
  request: { params: ProgramParam, ...jsonBody(ProgramContent) },
  responses: { 201: jsonContent(ProgramDetailView), ...errorResponses },
});

export const scheduleImplementation = createRoute({
  method: "post",
  path: "/v1/programs/{programId}/implementation",
  tags: ["program"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  summary:
    "Jadwal pelaksanaan: 12-week start date and the weekly community series; needs an active membership",
  request: { params: ProgramParam, ...jsonBody(ImplementationRequest) },
  responses: { 200: jsonContent(ProgramDetailView), ...errorResponses },
});
