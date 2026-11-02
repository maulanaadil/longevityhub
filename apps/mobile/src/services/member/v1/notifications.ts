import type { NotificationListResponse, RegisterDeviceRequest } from "@repo/contracts";

import { data, http } from "@/config/http";

export const notifications = {
  inbox: () => data(http.get<NotificationListResponse>("/v1/me/notifications")),
  markRead: (notificationIds?: string[]) =>
    data(http.post<NotificationListResponse>("/v1/me/notifications/read", { notificationIds })),
  registerDevice: (body: RegisterDeviceRequest) => data(http.put<void>("/v1/me/devices", body)),
  unregisterDevice: (token: string, accessToken: string) =>
    data(http.delete<void>("/v1/me/devices", { data: { token }, accessToken })),
};
