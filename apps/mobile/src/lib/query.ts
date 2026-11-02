import type { InvoiceStatus, ProgramStatus, RegistrationStatus, ScheduleStatus, ScreeningStatus } from "@repo/contracts";
import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
});

export const keys = {
  registration: ["registration"] as const,
  hubs: ["hubs"] as const,
  registrations: ["registrations"] as const,
  registrationQueue: (status?: RegistrationStatus) => ["registrations", "queue", status ?? "SEMUA"] as const,
  registrationDetail: (profileId: string) => ["registrations", "detail", profileId] as const,
  packages: ["packages"] as const,
  package: (packageId: string) => ["packages", packageId] as const,
  screenings: ["screenings"] as const,
  screeningQueue: (status: ScreeningStatus, search: object = {}) => ["screenings", "queue", status, search] as const,
  screeningDetail: (screeningId: string) => ["screenings", "detail", screeningId] as const,
  invoices: ["invoices"] as const,
  invoiceQueue: (status: InvoiceStatus) => ["invoices", "queue", status] as const,
  invoiceDetail: (invoiceId: string) => ["invoices", "detail", invoiceId] as const,
  coaches: (hubId: string) => ["coaches", hubId] as const,
  doctors: (hubId: string) => ["doctors", hubId] as const,
  schedules: ["schedules"] as const,
  scheduleQueue: (status: ScheduleStatus, profileId?: string) =>
    ["schedules", "queue", status, profileId ?? "all"] as const,
  pendingBaseline: ["schedules", "pending-baseline"] as const,
  scheduleDetail: (scheduleId: string) => ["schedules", "detail", scheduleId] as const,
  mySchedules: ["schedules", "mine"] as const,
  screeningVisit: (doctorUserId?: string) => ["schedules", "mine", "screening-visit", doctorUserId ?? "auto"] as const,
  baseline: (profileId: string) => ["baseline", profileId] as const,
  myBaseline: ["baseline", "me"] as const,
  myProgram: ["program", "me"] as const,
  programCoaches: ["program", "me", "coaches"] as const,
  coachingOptions: ["program", "me", "coaching"] as const,
  programs: ["programs"] as const,
  programQueue: (status?: ProgramStatus) => ["programs", "queue", status ?? "default"] as const,
  programDetail: (programId: string) => ["programs", "detail", programId] as const,
  communityEvents: ["community-events"] as const,
  communityEvent: (eventId: string) => ["community-events", "detail", eventId] as const,
  communityCandidates: (eventId: string) => ["community-events", "candidates", eventId] as const,
  myCommunityEvents: ["community-events", "mine"] as const,
  notifications: ["notifications"] as const,
};
