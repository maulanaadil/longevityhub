import type { ProfileView, ProgramDetailView, ProgramStatus } from "@repo/contracts";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useMyProgram = () => useQuery({ queryKey: keys.myProgram, queryFn: () => api.member.v1.program.mine() });

export const useProgramCoaches = () =>
  useQuery({
    queryKey: keys.programCoaches,
    queryFn: () => api.member.v1.program.coaches().then((r) => r.items),
  });

export const useMemberProgramCache = () => {
  const client = useQueryClient();
  return (profile?: ProfileView) => {
    if (profile) client.setQueryData(keys.registration, profile);
    else client.invalidateQueries({ queryKey: keys.registration });
    client.invalidateQueries({ queryKey: ["program"] });
    client.invalidateQueries({ queryKey: keys.mySchedules });
  };
};

export const useProgramQueue = (status?: ProgramStatus) =>
  useInfiniteQuery({
    queryKey: keys.programQueue(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.member.v1.program.list({ status, limit: 30, cursor: pageParam ?? undefined }),
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const useProgramDetail = (programId: string) =>
  useQuery({
    queryKey: keys.programDetail(programId),
    queryFn: () => api.member.v1.program.get(programId),
  });

export const useProgramCache = () => {
  const client = useQueryClient();
  return (view: ProgramDetailView) => {
    client.setQueryData(keys.programDetail(view.programId), view);
    client.invalidateQueries({ queryKey: [...keys.programs, "queue"] });
  };
};
