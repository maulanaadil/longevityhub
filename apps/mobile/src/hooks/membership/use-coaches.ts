import { useQuery } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useCoaches = (hubId: string | undefined) =>
  useQuery({
    queryKey: keys.coaches(hubId ?? ""),
    queryFn: () => api.member.v1.membership.coaches(hubId ?? "").then((r) => r.items),
    enabled: !!hubId,
  });

export const useDoctors = (hubId: string | undefined) =>
  useQuery({
    queryKey: keys.doctors(hubId ?? ""),
    queryFn: () => api.member.v1.membership.doctors(hubId ?? "").then((r) => r.items),
    enabled: !!hubId,
  });
