import { createRoute } from "@hono/zod-openapi";
import {
  PackageInput,
  PackageListQuery,
  PackageListResponse,
  PackageView,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import { PackageParam, packageAdmins } from "../../shared/http";

export const listPackages = createRoute({
  method: "get",
  path: "/v1/packages",
  tags: ["packages"],
  security: bearerSecurity,
  summary:
    "Package catalogue; inactive packages only for SUPER_ADMIN_IT with includeInactive=true",
  request: { query: PackageListQuery },
  responses: { 200: jsonContent(PackageListResponse), ...errorResponses },
});

export const getPackage = createRoute({
  method: "get",
  path: "/v1/packages/{packageId}",
  tags: ["packages"],
  security: bearerSecurity,
  request: { params: PackageParam },
  responses: { 200: jsonContent(PackageView), ...errorResponses },
});

export const createPackage = createRoute({
  method: "post",
  path: "/v1/packages",
  tags: ["packages"],
  security: bearerSecurity,
  middleware: [packageAdmins],
  request: jsonBody(PackageInput),
  responses: { 201: jsonContent(PackageView), ...errorResponses },
});

export const updatePackage = createRoute({
  method: "put",
  path: "/v1/packages/{packageId}",
  tags: ["packages"],
  security: bearerSecurity,
  middleware: [packageAdmins],
  summary: "Replace a package and its prices",
  request: { params: PackageParam, ...jsonBody(PackageInput) },
  responses: { 200: jsonContent(PackageView), ...errorResponses },
});

export const deletePackage = createRoute({
  method: "delete",
  path: "/v1/packages/{packageId}",
  tags: ["packages"],
  security: bearerSecurity,
  middleware: [packageAdmins],
  request: { params: PackageParam },
  responses: { 204: { description: "Deleted" }, ...errorResponses },
});
