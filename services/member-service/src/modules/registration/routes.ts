import { createRoute } from "@hono/zod-openapi";
import {
  DocumentUploadRequest,
  DocumentUploadResponse,
  ProfileView,
  RegisterProfileRequest,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import { DocumentParam, memberOnly } from "../../shared/http";

export const register = createRoute({
  method: "post",
  path: "/v1/me/registration",
  tags: ["registration"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "Submit the onboarding data; the member becomes Calon Member",
  request: jsonBody(RegisterProfileRequest),
  responses: { 201: jsonContent(ProfileView), ...errorResponses },
});

export const getMine = createRoute({
  method: "get",
  path: "/v1/me/registration",
  tags: ["registration"],
  security: bearerSecurity,
  middleware: [memberOnly],
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});

export const createDocumentUpload = createRoute({
  method: "post",
  path: "/v1/me/registration/documents/upload-url",
  tags: ["registration"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary:
    "Short-lived URL to upload the KTP photo or the motivation video while waiting for verification",
  request: jsonBody(DocumentUploadRequest),
  responses: {
    201: jsonContent(DocumentUploadResponse),
    ...errorResponses,
  },
});

export const confirmDocument = createRoute({
  method: "post",
  path: "/v1/me/registration/documents/{documentId}/confirm",
  tags: ["registration"],
  security: bearerSecurity,
  middleware: [memberOnly],
  request: { params: DocumentParam },
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});

export const reapply = createRoute({
  method: "post",
  path: "/v1/me/registration/reapply",
  tags: ["registration"],
  security: bearerSecurity,
  middleware: [memberOnly],
  responses: { 200: jsonContent(ProfileView), ...errorResponses },
});
