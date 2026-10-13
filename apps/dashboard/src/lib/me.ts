import type { MeResponse, Role } from "@repo/contracts";
import { notFound } from "next/navigation";
import { cache } from "react";

import { staffApi } from "@/lib/gateway";

export const getMe = cache(() => staffApi<MeResponse>("/v1/users/me"));

export const hasRole = (me: MeResponse, ...roles: Role[]) =>
  me.roles.some((r) => roles.includes(r));

/** Pages and actions check roles themselves; hiding a menu item is not access control (X-R01). */
export async function requireRole(...roles: Role[]) {
  const me = await getMe();
  if (!hasRole(me, ...roles)) notFound();
  return me;
}

export const VERIFIER_ROLES: Role[] = [
  "ADMIN_CRM",
  "HUB_LEAD",
  "SUPER_ADMIN_IT",
];
export const PACKAGE_ADMIN_ROLES: Role[] = ["SUPER_ADMIN_IT"];
export const SCHEDULER_ROLES: Role[] = [...VERIFIER_ROLES, "HEALTH_COACH"];
