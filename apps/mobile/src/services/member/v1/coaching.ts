import type { BookCoachingRequest, CoachingOptions, ScheduleView } from "@repo/contracts";

import { data, http } from "@/config/http";

export const coaching = {
  options: () => data(http.get<CoachingOptions>("/v1/me/coaching/options")),
  bookSession: (body: BookCoachingRequest) => data(http.put<ScheduleView>("/v1/me/coaching/session", body)),
};
