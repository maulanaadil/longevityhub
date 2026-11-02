import type { HubView } from "@repo/contracts";

import { data, http } from "@/config/http";

export const hubs = {
  list: () => data(http.get<{ items: HubView[] }>("/v1/hubs", { anonymous: true })),
};
