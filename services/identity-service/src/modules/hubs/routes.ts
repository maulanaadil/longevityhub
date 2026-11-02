import { createRoute, z } from "@hono/zod-openapi";
import { CreateHubRequest, HubView, UpdateHubRequest } from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
  requireRoles,
} from "@repo/service-kit";
import type { Guards } from "../../shared/http";

export const hubRoutes = ({ auth, idem, optionalAuth }: Guards) => ({
  listHubs: createRoute({
    method: "get",
    path: "/v1/hubs",
    tags: ["hubs"],
    summary: "Active hubs (public: hub picker in registration)",
    middleware: [optionalAuth],
    request: {
      query: z.object({
        includeInactive: z.enum(["true", "false"]).optional(),
      }),
    },
    responses: {
      200: jsonContent(z.object({ items: z.array(HubView) })),
      ...errorResponses,
    },
  }),

  createHub: createRoute({
    method: "post",
    path: "/v1/hubs",
    tags: ["hubs"],
    security: bearerSecurity,
    middleware: [auth, requireRoles("SUPER_ADMIN_IT"), idem],
    request: jsonBody(CreateHubRequest),
    responses: { 201: jsonContent(HubView), ...errorResponses },
  }),

  updateHub: createRoute({
    method: "patch",
    path: "/v1/hubs/{id}",
    tags: ["hubs"],
    security: bearerSecurity,
    middleware: [auth, requireRoles("SUPER_ADMIN_IT")],
    request: {
      params: z.object({ id: z.uuid() }),
      ...jsonBody(UpdateHubRequest),
    },
    responses: { 200: jsonContent(HubView), ...errorResponses },
  }),
});
