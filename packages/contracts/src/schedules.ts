import { z } from "zod";
import { paginated, PaginationQuery } from "./common";
import { ScheduleStatus, ScheduleType } from "./enums";

export const CreateScheduleRequest = z.object({
  profileId: z.uuid(),
  type: ScheduleType,
  startsAt: z.iso.datetime({ offset: true }),
  durationMinutes: z.number().int().min(15).max(480).default(60),
  location: z.string().trim().min(2).max(200),
  officerUserId: z
    .uuid()
    .optional()
    .describe("Health Coach of the hub; defaults to the person scheduling"),
  notes: z.string().trim().max(1000).optional(),
});
export type CreateScheduleRequest = z.input<typeof CreateScheduleRequest>;

export const UpdateScheduleRequest = z
  .object({
    startsAt: z.iso.datetime({ offset: true }).optional(),
    durationMinutes: z.number().int().min(15).max(480).optional(),
    location: z.string().trim().min(2).max(200).optional(),
    notes: z.string().trim().max(1000).optional(),
    status: z.enum(["SELESAI", "DIBATALKAN"]).optional(),
  })
  .refine((u) => Object.keys(u).length > 0, "Tidak ada perubahan");
export type UpdateScheduleRequest = z.infer<typeof UpdateScheduleRequest>;

export const ScheduleView = z.object({
  scheduleId: z.uuid(),
  profileId: z.uuid(),
  fullName: z.string(),
  memberNumber: z.string().nullable(),
  type: ScheduleType,
  startsAt: z.string(),
  durationMinutes: z.number().int(),
  location: z.string(),
  officer: z.object({ userId: z.uuid(), name: z.string() }),
  notes: z.string().nullable(),
  motivationNote: z
    .string()
    .nullable()
    .describe("Admin Hub's note on why the member joined; null for the member"),
  status: ScheduleStatus,
  createdAt: z.string(),
});
export type ScheduleView = z.infer<typeof ScheduleView>;

export const ScheduleListQuery = PaginationQuery.extend({
  status: ScheduleStatus.default("TERJADWAL"),
  profileId: z.uuid().optional(),
  from: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("Only schedules starting at or after this instant"),
  to: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("Only schedules starting before this instant"),
});
export const ScheduleListResponse = paginated(ScheduleView);

/** Active members still without a baseline; due 3 business days after activation (SOP langkah 11). */
export const PendingBaselineItem = z.object({
  profileId: z.uuid(),
  fullName: z.string(),
  memberNumber: z.string().nullable(),
  packageName: z.string(),
  coach: z.object({ userId: z.uuid(), name: z.string() }).nullable(),
  activatedAt: z.string(),
  dueAt: z.string(),
  overdue: z.boolean(),
});
export type PendingBaselineItem = z.infer<typeof PendingBaselineItem>;
export const PendingBaselineResponse = z.object({
  items: z.array(PendingBaselineItem),
});

export const MyScheduleResponse = z.object({ items: z.array(ScheduleView) });
