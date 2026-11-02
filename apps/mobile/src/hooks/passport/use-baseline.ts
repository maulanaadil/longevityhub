import type { BaselineView } from "@repo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useBaseline = (profileId: string) =>
  useQuery({
    queryKey: keys.baseline(profileId),
    queryFn: () => api.member.v1.passport.baseline(profileId),
  });

export const useMyBaseline = () =>
  useQuery({ queryKey: keys.myBaseline, queryFn: () => api.member.v1.passport.myBaseline() });

export const useSetBaseline = () => {
  const client = useQueryClient();
  return (view: BaselineView) => client.setQueryData(keys.baseline(view.profileId), view);
};
