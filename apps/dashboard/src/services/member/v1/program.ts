import type { ImplementationRequest, ProgramDetailView } from "@repo/contracts";

import { http } from "@/config/http";

export const program = {
  scheduleImplementation: (programId: string, body: ImplementationRequest) =>
    http.post<ProgramDetailView>(
      `/v1/programs/${programId}/implementation`,
      body,
    ),
};
