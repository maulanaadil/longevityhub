import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useNotifications = () =>
  useQuery({
    queryKey: keys.notifications,
    queryFn: () => api.notification.v1.notifications.inbox(),
    refetchInterval: 60_000,
  });

export const useMarkNotificationsRead = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (notificationIds?: string[]) => api.notification.v1.notifications.markRead(notificationIds),
    onSuccess: (inbox) => client.setQueryData(keys.notifications, inbox),
  });
};
