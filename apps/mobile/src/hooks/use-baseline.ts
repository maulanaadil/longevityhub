import type { BaselineDomain, BaselineView, RecordBaselineRequest } from "@repo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

export const useBaseline = (profileId: string) =>
  useQuery({
    queryKey: keys.baseline(profileId),
    queryFn: () => api.get<BaselineView>(`/v1/members/${profileId}/baseline`),
  });

export const useMyBaseline = () =>
  useQuery({ queryKey: keys.myBaseline, queryFn: () => api.get<BaselineView>("/v1/me/baseline") });

export const useSetBaseline = () => {
  const client = useQueryClient();
  return (view: BaselineView) => client.setQueryData(keys.baseline(view.profileId), view);
};

export const recordBaseline = (profileId: string, domain: BaselineDomain, body: RecordBaselineRequest) =>
  api.put<BaselineView>(`/v1/members/${profileId}/baseline/${domain}`, body);

export const validateBaseline = (profileId: string, domain: BaselineDomain) =>
  api.post<BaselineView>(`/v1/members/${profileId}/baseline/${domain}/validate`);
