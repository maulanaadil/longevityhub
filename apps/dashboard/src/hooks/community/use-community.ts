import { useQuery } from "@tanstack/react-query";

import { fetchUpcomingSessions } from "@/app/(app)/community/queries";
import type { SessionRow } from "@/lib/community";
import { keys } from "@/lib/query";

/** The queryFn is a server action: the staff token lives in a cookie the browser never reads. */
export const useUpcomingSessions = (initialData: SessionRow[]) =>
  useQuery({
    queryKey: keys.communityUpcoming,
    queryFn: fetchUpcomingSessions,
    initialData,
  });
