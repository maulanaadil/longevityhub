import type { PackageListResponse, PackageView } from "@repo/contracts";

import { data, http } from "@/config/http";

export const packages = {
  list: () => data(http.get<PackageListResponse>("/v1/packages")),
  get: (packageId: string) => data(http.get<PackageView>(`/v1/packages/${packageId}`)),
};
