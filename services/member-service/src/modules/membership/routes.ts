import { createRoute, z } from "@hono/zod-openapi";
import {
  CoachListResponse,
  CompleteOnboardingRequest,
  PassportDataRequest,
  PassportPrintView,
  ProfileView,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import { PassportParam, hubAdmins, memberOnly } from "../../shared/http";

export const savePassportData = createRoute({
  method: "put",
  path: "/v1/me/passport-data",
  tags: ["membership"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary:
    "Address, communication preference and emergency contact for the Paspor Sehat (needed before choosing a package)",
  request: jsonBody(PassportDataRequest),
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});

export const listCoaches = createRoute({
  method: "get",
  path: "/v1/coaches",
  tags: ["membership"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  summary: "Health Coaches of a hub, to assign to a membership",
  request: { query: z.object({ hubId: z.uuid() }) },
  responses: { 200: jsonContent(CoachListResponse), ...errorResponses },
});

export const listDoctors = createRoute({
  method: "get",
  path: "/v1/doctors",
  tags: ["membership"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  summary: "Doctors of a hub, to run the first screening at the Hub",
  request: { query: z.object({ hubId: z.uuid() }) },
  responses: { 200: jsonContent(CoachListResponse), ...errorResponses },
});

export const passportForPrint = createRoute({
  method: "get",
  path: "/v1/passports/{passportId}",
  tags: ["membership"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  summary: "Data for the printable Paspor Sehat",
  request: { params: PassportParam },
  responses: { 200: jsonContent(PassportPrintView), ...errorResponses },
});

export const completeOnboarding = createRoute({
  method: "post",
  path: "/v1/me/onboarding",
  tags: ["membership"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "Member confirms the onboarding guide after activation",
  request: jsonBody(CompleteOnboardingRequest),
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});
