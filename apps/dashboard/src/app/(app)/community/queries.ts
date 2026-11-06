"use server";

import { upcomingSessions, type SessionRow } from "@/lib/community";
import { requireRole, SCHEDULER_ROLES } from "@/lib/me";

/** Read path for `useQuery`: runs on the server, so the staff token stays in the cookie. */
export async function fetchUpcomingSessions(): Promise<SessionRow[]> {
  await requireRole(...SCHEDULER_ROLES);
  return upcomingSessions();
}
