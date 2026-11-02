import { createRoute } from "@hono/zod-openapi";
import {
  ProfileView,
  RegistrationQueueQuery,
  RegistrationQueueResponse,
  RejectRequest,
  VerifyRegistrationRequest,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import { ProfileParam, hubAdmins } from "../../shared/http";

export const listQueue = createRoute({
  method: "get",
  path: "/v1/registrations",
  tags: ["verification"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  summary: "Verification queue of the actor's hubs (oldest first)",
  request: { query: RegistrationQueueQuery },
  responses: {
    200: jsonContent(RegistrationQueueResponse),
    ...errorResponses,
  },
});

export const getForStaff = createRoute({
  method: "get",
  path: "/v1/registrations/{profileId}",
  tags: ["verification"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  request: { params: ProfileParam },
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});

export const verify = createRoute({
  method: "post",
  path: "/v1/registrations/{profileId}/verify",
  tags: ["verification"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  summary:
    "Verify the Calon Member after reviewing the motivation video and identifying the KTP: issues the Member ID and opens the first screening",
  request: {
    params: ProfileParam,
    ...jsonBody(VerifyRegistrationRequest),
  },
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});

export const reject = createRoute({
  method: "post",
  path: "/v1/registrations/{profileId}/reject",
  tags: ["verification"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  request: { params: ProfileParam, ...jsonBody(RejectRequest) },
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});
