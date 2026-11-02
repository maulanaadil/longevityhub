import { createRoute } from "@hono/zod-openapi";
import { ProfileView, SubmitAgreementsRequest } from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import { memberOnly } from "../../shared/http";

export const submitAgreements = createRoute({
  method: "post",
  path: "/v1/me/agreements",
  tags: ["agreements"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary:
    "Accept hak & kewajiban and consents (after an eligible screening); appends a new decision per document",
  request: jsonBody(SubmitAgreementsRequest),
  responses: { 201: jsonContent(ProfileView), ...errorResponses },
});
