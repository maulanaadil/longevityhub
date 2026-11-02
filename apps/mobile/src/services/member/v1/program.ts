import type {
  ImplementationRequest,
  ProfileView,
  ProgramCoachOptions,
  ProgramContent,
  ProgramDecisionRequest,
  ProgramDetailView,
  ProgramQueueQuery,
  ProgramQueueResponse,
  ProgramView,
} from "@repo/contracts";

import { data, http } from "@/config/http";

export const program = {
  mine: () => data(http.get<ProgramView>("/v1/me/program")),
  coaches: () => data(http.get<ProgramCoachOptions>("/v1/me/program/coaches")),
  decide: (body: ProgramDecisionRequest) => data(http.post<ProfileView>("/v1/me/program/decision", body)),
  chooseCoach: (coachUserId: string) => data(http.put<ProfileView>("/v1/me/program/coach", { coachUserId })),
  list: (params: Partial<ProgramQueueQuery>) => data(http.get<ProgramQueueResponse>("/v1/programs", { params })),
  get: (programId: string) => data(http.get<ProgramDetailView>(`/v1/programs/${programId}`)),
  submitVersion: (programId: string, content: ProgramContent) =>
    data(http.post<ProgramDetailView>(`/v1/programs/${programId}/versions`, content)),
  scheduleImplementation: (programId: string, body: ImplementationRequest) =>
    data(http.post<ProgramDetailView>(`/v1/programs/${programId}/implementation`, body)),
};
