import type { HubView, RegistrationView } from "@repo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError } from "@/lib/api";
import { keys } from "@/lib/query";

/** The member's registration; created on first load right after sign-up (idempotent on the server). */
export const useRegistration = () =>
  useQuery({
    queryKey: keys.registration,
    queryFn: async () => {
      try {
        return await api.get<RegistrationView>("/v1/me/registration");
      } catch (error) {
        if (error instanceof ApiError && error.code === "REGISTRATION_NOT_FOUND") {
          return api.post<RegistrationView>("/v1/me/registration");
        }
        throw error;
      }
    },
  });

export const useSetRegistration = () => {
  const client = useQueryClient();
  return (view: RegistrationView) => client.setQueryData(keys.registration, view);
};

export const useHubs = () =>
  useQuery({
    queryKey: keys.hubs,
    queryFn: () => api.public<{ items: HubView[] }>("/v1/hubs").then((r) => r.items),
    staleTime: 10 * 60_000,
  });
