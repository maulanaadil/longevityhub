import { useQuery } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useCoachingOptions = () =>
  useQuery({ queryKey: keys.coachingOptions, queryFn: () => api.member.v1.coaching.options() });
