import type {
  PackageInput,
  PackageListQuery,
  PackageListResponse,
  PackageView,
} from "@repo/contracts";

import { http } from "@/config/http";

export const packages = {
  list: (params: PackageListQuery = {}) =>
    http.get<PackageListResponse>("/v1/packages", { params }),
  get: (packageId: string) =>
    http.get<PackageView>(`/v1/packages/${packageId}`),
  create: (body: PackageInput) => http.post<PackageView>("/v1/packages", body),
  update: (packageId: string, body: PackageInput) =>
    http.put<PackageView>(`/v1/packages/${packageId}`, body),
  remove: (packageId: string) => http.delete<void>(`/v1/packages/${packageId}`),
};
