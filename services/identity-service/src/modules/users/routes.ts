import { createRoute, z } from "@hono/zod-openapi";
import {
  AssignRoleRequest,
  MeResponse,
  ReasonRequest,
  ResetLinkResponse,
  Role,
  StaffInvitationRequest,
  StaffInvitationResponse,
  StaffUserView,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
  requireRoles,
} from "@repo/service-kit";

const UserIdParam = z.object({ id: z.uuid() });

export const ACCOUNT_ACTIONS = ["deactivate", "reactivate", "unlock"] as const;

export const me = createRoute({
  method: "get",
  path: "/v1/users/me",
  tags: ["users"],
  security: bearerSecurity,
  responses: { 200: jsonContent(MeResponse), ...errorResponses },
});

export const listStaff = createRoute({
  method: "get",
  path: "/v1/users",
  tags: ["users"],
  security: bearerSecurity,
  middleware: [requireRoles("SUPER_ADMIN_IT", "HUB_LEAD")],
  request: {
    query: z.object({ hubId: z.uuid().optional(), role: Role.optional() }),
  },
  responses: {
    200: jsonContent(z.object({ items: z.array(StaffUserView) })),
    ...errorResponses,
  },
});

export const inviteStaff = createRoute({
  method: "post",
  path: "/v1/users/invitations",
  tags: ["users"],
  security: bearerSecurity,
  middleware: [requireRoles("SUPER_ADMIN_IT", "HUB_LEAD")],
  summary: "Invite a staff member (link shared manually in Phase 1)",
  request: jsonBody(StaffInvitationRequest),
  responses: {
    201: jsonContent(StaffInvitationResponse),
    ...errorResponses,
  },
});

export const assignRole = createRoute({
  method: "post",
  path: "/v1/users/{id}/roles",
  tags: ["users"],
  security: bearerSecurity,
  middleware: [requireRoles("SUPER_ADMIN_IT", "HUB_LEAD")],
  request: { params: UserIdParam, ...jsonBody(AssignRoleRequest) },
  responses: {
    201: jsonContent(z.object({ assignmentId: z.uuid() })),
    ...errorResponses,
  },
});

export const revokeRole = createRoute({
  method: "delete",
  path: "/v1/users/{id}/roles/{assignmentId}",
  tags: ["users"],
  security: bearerSecurity,
  middleware: [requireRoles("SUPER_ADMIN_IT")],
  request: { params: z.object({ id: z.uuid(), assignmentId: z.uuid() }) },
  responses: { 204: { description: "Revoked" }, ...errorResponses },
});

export const setAccountStatus = (action: (typeof ACCOUNT_ACTIONS)[number]) =>
  createRoute({
    method: "post",
    path: `/v1/users/{id}/${action}`,
    tags: ["users"],
    security: bearerSecurity,
    middleware: [requireRoles("SUPER_ADMIN_IT")],
    request: { params: UserIdParam, ...jsonBody(ReasonRequest) },
    responses: { 204: { description: "Done" }, ...errorResponses },
  });

export const createPasswordResetLink = createRoute({
  method: "post",
  path: "/v1/users/{id}/password-reset-link",
  tags: ["users"],
  security: bearerSecurity,
  middleware: [requireRoles("SUPER_ADMIN_IT")],
  summary: "Staff-assisted password reset link (members: via member-service)",
  request: { params: UserIdParam },
  responses: { 201: jsonContent(ResetLinkResponse), ...errorResponses },
});

export const revokeSessions = createRoute({
  method: "post",
  path: "/v1/sessions/{id}/revoke-all",
  tags: ["users"],
  security: bearerSecurity,
  middleware: [requireRoles("SUPER_ADMIN_IT")],
  request: { params: UserIdParam },
  responses: { 204: { description: "Revoked" }, ...errorResponses },
});
