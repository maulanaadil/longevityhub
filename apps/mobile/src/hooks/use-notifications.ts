import type { NotificationView } from "@repo/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

type Inbox = { items: NotificationView[]; unreadCount: number };

export const useNotifications = () =>
  useQuery({
    queryKey: keys.notifications,
    queryFn: () => api.get<Inbox>("/v1/me/notifications"),
    refetchInterval: 60_000,
  });

export const useMarkNotificationsRead = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (notificationIds?: string[]) => api.post<Inbox>("/v1/me/notifications/read", { notificationIds }),
    onSuccess: (inbox) => client.setQueryData(keys.notifications, inbox),
  });
};
