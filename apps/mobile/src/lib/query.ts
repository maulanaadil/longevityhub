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
  consentTexts: ["consent-texts"] as const,
  hubs: ["hubs"] as const,
  queue: ["queue"] as const,
  review: (profileId: string) => ["review", profileId] as const,
};
