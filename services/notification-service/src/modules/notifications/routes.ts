import { createRoute } from "@hono/zod-openapi";
import {
  MarkNotificationsReadRequest,
  NotificationListResponse,
  RegisterDeviceRequest,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";

export const listMine = createRoute({
  method: "get",
  path: "/v1/me/notifications",
  tags: ["notifications"],
  security: bearerSecurity,
  summary: "Latest 50 notifications of the signed-in user, any role",
  responses: {
    200: jsonContent(NotificationListResponse),
    ...errorResponses,
  },
});

export const markRead = createRoute({
  method: "post",
  path: "/v1/me/notifications/read",
  tags: ["notifications"],
  security: bearerSecurity,
  request: jsonBody(MarkNotificationsReadRequest),
  responses: {
    200: jsonContent(NotificationListResponse),
    ...errorResponses,
  },
});

export const registerDevice = createRoute({
  method: "put",
  path: "/v1/me/devices",
  tags: ["notifications"],
  security: bearerSecurity,
  summary: "Register this phone's Expo push token for the signed-in user",
  request: jsonBody(RegisterDeviceRequest),
  responses: { 204: { description: "Registered" }, ...errorResponses },
});

export const unregisterDevice = createRoute({
  method: "delete",
  path: "/v1/me/devices",
  tags: ["notifications"],
  security: bearerSecurity,
  summary: "Forget this phone's push token, on sign-out",
  request: jsonBody(RegisterDeviceRequest.pick({ token: true })),
  responses: { 204: { description: "Removed" }, ...errorResponses },
});
