import type {
  CommunityEventListQuery,
  CommunityEventListResponse,
} from "@repo/contracts";

import { http } from "@/config/http";

export const community = {
  list: (params: CommunityEventListQuery) =>
    http.get<CommunityEventListResponse>("/v1/community-events", { params }),
};
