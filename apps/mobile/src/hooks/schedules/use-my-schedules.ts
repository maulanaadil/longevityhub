import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useMySchedules = () =>
  useQuery({
    queryKey: keys.mySchedules,
    queryFn: () => api.member.v1.schedules.mine().then((r) => r.items),
  });

export const useScreeningVisitOptions = (doctorUserId?: string) =>
  useQuery({
    queryKey: keys.screeningVisit(doctorUserId),
    queryFn: () => api.member.v1.schedules.screeningVisitOptions({ doctorUserId }),
    placeholderData: keepPreviousData,
  });
