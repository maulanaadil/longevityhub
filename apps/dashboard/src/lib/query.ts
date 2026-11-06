import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "@/config/api-error";

const FRESH_MS = 30_000;
const MAX_RETRIES = 2;

export const keys = {
  communityUpcoming: ["community", "upcoming"] as const,
};

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: FRESH_MS,
        refetchOnWindowFocus: true,
        retry: (count, error) =>
          !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
          count < MAX_RETRIES,
      },
    },
  });
