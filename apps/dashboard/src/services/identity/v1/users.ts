import type { MeResponse } from "@repo/contracts";

import { http } from "@/config/http";

export const users = {
  me: () => http.get<MeResponse>("/v1/users/me"),
};
