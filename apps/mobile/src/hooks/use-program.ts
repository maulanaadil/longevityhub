import type {
  CoachingOptions,
  ImplementationRequest,
  ProfileView,
  ProgramContent,
  ProgramDecisionRequest,
  ProgramDetailView,
  ProgramQueueItem,
  ProgramStatus,
  ProgramView,
  ScheduleView,
} from "@repo/contracts";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

export const useMyProgram = () =>
  useQuery({ queryKey: keys.myProgram, queryFn: () => api.get<ProgramView>("/v1/me/program") });

export const useProgramCoaches = () =>
  useQuery({
    queryKey: keys.programCoaches,
    queryFn: () => api.get<{ items: { userId: string; name: string }[] }>("/v1/me/program/coaches").then((r) => r.items),
  });

export const decideProgram = (body: ProgramDecisionRequest) => api.post<ProfileView>("/v1/me/program/decision", body);

export const chooseCoach = (coachUserId: string) => api.put<ProfileView>("/v1/me/program/coach", { coachUserId });

export const useCoachingOptions = () =>
  useQuery({ queryKey: keys.coachingOptions, queryFn: () => api.get<CoachingOptions>("/v1/me/coaching/options") });

export const bookCoaching = (body: { date: string; time: string }) =>
  api.put<ScheduleView>("/v1/me/coaching/session", body);

/** Member-side writes change the profile, the program and the schedules shown on Beranda. */
export const useMemberProgramCache = () => {
  const client = useQueryClient();
  return (profile?: ProfileView) => {
    if (profile) client.setQueryData(keys.registration, profile);
    else client.invalidateQueries({ queryKey: keys.registration });
    client.invalidateQueries({ queryKey: ["program"] });
    client.invalidateQueries({ queryKey: keys.mySchedules });
  };
};

type Page = { items: ProgramQueueItem[]; nextCursor: string | null };

export const useProgramQueue = (status?: ProgramStatus) =>
  useInfiniteQuery({
    queryKey: keys.programQueue(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: "30" });
      if (status) params.set("status", status);
      if (pageParam) params.set("cursor", pageParam);
      return api.get<Page>(`/v1/programs?${params}`);
    },
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const useProgramDetail = (programId: string) =>
  useQuery({
    queryKey: keys.programDetail(programId),
    queryFn: () => api.get<ProgramDetailView>(`/v1/programs/${programId}`),
  });

export const submitProgram = (programId: string, content: ProgramContent) =>
  api.post<ProgramDetailView>(`/v1/programs/${programId}/versions`, content);

export const scheduleImplementation = (programId: string, body: ImplementationRequest) =>
  api.post<ProgramDetailView>(`/v1/programs/${programId}/implementation`, body);

export const useProgramCache = () => {
  const client = useQueryClient();
  return (view: ProgramDetailView) => {
    client.setQueryData(keys.programDetail(view.programId), view);
    client.invalidateQueries({ queryKey: [...keys.programs, "queue"] });
  };
};
