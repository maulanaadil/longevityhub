import type { CoachView } from "@repo/contracts";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

export const useCoaches = (hubId: string | undefined) =>
  useQuery({
    queryKey: keys.coaches(hubId ?? ""),
    queryFn: () => api.get<{ items: CoachView[] }>(`/v1/coaches?hubId=${hubId}`).then((r) => r.items),
    enabled: !!hubId,
  });

export const useDoctors = (hubId: string | undefined) =>
  useQuery({
    queryKey: keys.doctors(hubId ?? ""),
    queryFn: () => api.get<{ items: CoachView[] }>(`/v1/doctors?hubId=${hubId}`).then((r) => r.items),
    enabled: !!hubId,
  });
