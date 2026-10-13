import type { ScreeningStatus } from "@repo/contracts";
import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
});

export const keys = {
  registration: ["registration"] as const,
  hubs: ["hubs"] as const,
  packages: ["packages"] as const,
  package: (packageId: string) => ["packages", packageId] as const,
  screenings: ["screenings"] as const,
  screeningQueue: (status: ScreeningStatus) => ["screenings", "queue", status] as const,
  screeningDetail: (screeningId: string) => ["screenings", "detail", screeningId] as const,
};
