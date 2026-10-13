import type { HubView, ProfileView } from "@repo/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError } from "@/lib/api";
import { keys } from "@/lib/query";

/** `null` means the member signed up but has not submitted the profile yet. */
export const useRegistration = () =>
  useQuery({
    queryKey: keys.registration,
    queryFn: async () => {
      try {
        return await api.get<ProfileView>("/v1/me/registration");
      } catch (error) {
        if (error instanceof ApiError && error.code === "REGISTRATION_NOT_FOUND") return null;
        throw error;
      }
    },
  });

export const useSetRegistration = () => {
  const client = useQueryClient();
  return (view: ProfileView) => client.setQueryData(keys.registration, view);
};

export const useHubs = () =>
  useQuery({
    queryKey: keys.hubs,
    queryFn: () => api.public<{ items: HubView[] }>("/v1/hubs").then((r) => r.items),
    staleTime: 10 * 60_000,
  });
