import type { BaselineDomain, BaselineView, RecordBaselineRequest } from "@repo/contracts";

import { data, http } from "@/config/http";

export const passport = {
  myBaseline: () => data(http.get<BaselineView>("/v1/me/baseline")),
  baseline: (profileId: string) => data(http.get<BaselineView>(`/v1/members/${profileId}/baseline`)),
  recordBaseline: (profileId: string, domain: BaselineDomain, body: RecordBaselineRequest) =>
    data(http.put<BaselineView>(`/v1/members/${profileId}/baseline/${domain}`, body)),
  validateBaseline: (profileId: string, domain: BaselineDomain) =>
    data(http.post<BaselineView>(`/v1/members/${profileId}/baseline/${domain}/validate`, {})),
};
