import { useQuery } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const usePackages = () =>
  useQuery({
    queryKey: keys.packages,
    queryFn: () => api.member.v1.packages.list().then((r) => r.items),
  });

export const usePackage = (packageId: string) =>
  useQuery({
    queryKey: keys.package(packageId),
    queryFn: () => api.member.v1.packages.get(packageId),
  });
