import { useQuery } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useHubs = () =>
  useQuery({
    queryKey: keys.hubs,
    queryFn: () => api.identity.v1.hubs.list().then((r) => r.items),
    staleTime: 10 * 60_000,
  });
