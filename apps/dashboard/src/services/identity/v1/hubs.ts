import type { HubView } from "@repo/contracts";

import { http } from "@/config/http";

export const hubs = {
  list: () => http.get<{ items: HubView[] }>("/v1/hubs", { anonymous: true }),
};
