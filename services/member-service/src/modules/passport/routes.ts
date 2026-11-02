import { createRoute } from "@hono/zod-openapi";
import { BaselineView, RecordBaselineRequest } from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import {
  BaselineParam,
  ProfileParam,
  baselineStaff,
  coaches,
  memberOnly,
} from "../../shared/http";

export const myBaseline = createRoute({
  method: "get",
  path: "/v1/me/baseline",
  tags: ["passport"],
  security: bearerSecurity,
  middleware: [memberOnly],
  responses: { 200: jsonContent(BaselineView), ...errorResponses },
});

export const getBaseline = createRoute({
  method: "get",
  path: "/v1/members/{profileId}/baseline",
  tags: ["passport"],
  security: bearerSecurity,
  middleware: [baselineStaff],
  request: { params: ProfileParam },
  responses: { 200: jsonContent(BaselineView), ...errorResponses },
});

export const recordBaseline = createRoute({
  method: "put",
  path: "/v1/members/{profileId}/baseline/{domain}",
  tags: ["passport"],
  security: bearerSecurity,
  middleware: [baselineStaff],
  summary:
    "Record a baseline domain (SRS M1-R02); a recorded domain gets a new version with a change reason",
  request: { params: BaselineParam, ...jsonBody(RecordBaselineRequest) },
  responses: { 200: jsonContent(BaselineView), ...errorResponses },
});

export const validateBaseline = createRoute({
  method: "post",
  path: "/v1/members/{profileId}/baseline/{domain}/validate",
  tags: ["passport"],
  security: bearerSecurity,
  middleware: [coaches],
  summary: "The member's Health Coach validates the latest version",
  request: { params: BaselineParam },
  responses: { 200: jsonContent(BaselineView), ...errorResponses },
});
