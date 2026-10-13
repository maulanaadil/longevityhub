import type { PackageView } from "@repo/contracts";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

export const usePackages = () =>
  useQuery({
    queryKey: keys.packages,
    queryFn: () => api.get<{ items: PackageView[] }>("/v1/packages").then((r) => r.items),
  });

export const usePackage = (packageId: string) =>
  useQuery({
    queryKey: keys.package(packageId),
    queryFn: () => api.get<PackageView>(`/v1/packages/${packageId}`),
  });
