import { createRoute, z } from "@hono/zod-openapi";
import {
  AcceptInvitationRequest,
  MfaEnrollResponse,
  MfaVerifyRequest,
  RefreshRequest,
  ResetPasswordRequest,
  SignInRequest,
  SignUpRequest,
  TokenResponse,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";

export const signUp = createRoute({
  method: "post",
  path: "/v1/auth/sign-up",
  tags: ["auth"],
  summary: "Member public sign-up (phone + password, email optional)",
  request: jsonBody(SignUpRequest),
  responses: {
    201: jsonContent(TokenResponse, "Signed up and signed in"),
    ...errorResponses,
  },
});

export const signIn = createRoute({
  method: "post",
  path: "/v1/auth/sign-in",
  tags: ["auth"],
  summary: "Sign in with phone or email + password (+ TOTP for staff)",
  request: jsonBody(SignInRequest),
  responses: { 200: jsonContent(TokenResponse), ...errorResponses },
});

export const refresh = createRoute({
  method: "post",
  path: "/v1/auth/refresh",
  tags: ["auth"],
  summary: "Rotate refresh token and get a new access token",
  request: jsonBody(RefreshRequest),
  responses: { 200: jsonContent(TokenResponse), ...errorResponses },
});

export const signOut = createRoute({
  method: "post",
  path: "/v1/auth/sign-out",
  tags: ["auth"],
  request: jsonBody(RefreshRequest),
  responses: { 204: { description: "Signed out" }, ...errorResponses },
});

export const acceptInvitation = createRoute({
  method: "post",
  path: "/v1/auth/accept-invitation",
  tags: ["auth"],
  summary: "Staff accepts invitation and sets a password",
  request: jsonBody(AcceptInvitationRequest),
  responses: {
    200: jsonContent(z.object({ userId: z.uuid() })),
    ...errorResponses,
  },
});

export const resetPassword = createRoute({
  method: "post",
  path: "/v1/auth/reset-password",
  tags: ["auth"],
  summary: "Set a new password with a staff-issued reset link",
  request: jsonBody(ResetPasswordRequest),
  responses: {
    204: { description: "Password changed" },
    ...errorResponses,
  },
});

export const enrollMfa = createRoute({
  method: "post",
  path: "/v1/auth/mfa/enroll",
  tags: ["auth"],
  security: bearerSecurity,
  summary: "Start TOTP enrollment (staff)",
  responses: { 200: jsonContent(MfaEnrollResponse), ...errorResponses },
});

export const verifyMfa = createRoute({
  method: "post",
  path: "/v1/auth/mfa/verify",
  tags: ["auth"],
  security: bearerSecurity,
  summary: "Confirm TOTP enrollment; returns MFA-verified tokens",
  request: jsonBody(MfaVerifyRequest),
  responses: { 200: jsonContent(TokenResponse), ...errorResponses },
});
