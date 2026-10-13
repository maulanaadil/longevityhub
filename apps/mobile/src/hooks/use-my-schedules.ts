import type { ScheduleView } from "@repo/contracts";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

export const useMySchedules = () =>
  useQuery({
    queryKey: keys.mySchedules,
    queryFn: () => api.get<{ items: ScheduleView[] }>("/v1/me/schedules").then((r) => r.items),
  });
