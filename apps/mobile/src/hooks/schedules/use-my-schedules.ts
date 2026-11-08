import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

const mySchedules = { queryKey: keys.mySchedules, queryFn: () => api.member.v1.schedules.mine() };

export const useMySchedules = () => useQuery({ ...mySchedules, select: (r) => r.items });

/** The member's hub zone (WIB, WITA or WIT), as the server resolves it. */
export const useMyHubTimezone = () => useQuery({ ...mySchedules, select: (r) => r.timezone });

export const useScreeningVisitOptions = (doctorUserId?: string) =>
  useQuery({
    queryKey: keys.screeningVisit(doctorUserId),
    queryFn: () => api.member.v1.schedules.screeningVisitOptions({ doctorUserId }),
    placeholderData: keepPreviousData,
  });
