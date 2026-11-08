import { z } from "zod";
import { LocalDate, paginated, PaginationQuery } from "./common";
import { HubTimezone, ScheduleStatus, ScheduleType } from "./enums";

export const CreateScheduleRequest = z.object({
  profileId: z.uuid(),
  type: ScheduleType,
  startsAt: z.iso.datetime({ offset: true }),
  durationMinutes: z.number().int().min(15).max(480).default(60),
  location: z.string().trim().min(2).max(200),
  officerUserId: z
    .uuid()
    .optional()
    .describe(
      "Health Coach of the hub, defaults to the person scheduling; for SKRINING a doctor of the hub (required)",
    ),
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
  hubTimezone: HubTimezone.describe(
    "The member's hub zone; startsAt is shown as wall-clock time there",
  ),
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
export type ScheduleListQuery = z.infer<typeof ScheduleListQuery>;
export const ScheduleListResponse = paginated(ScheduleView);
export type ScheduleListResponse = z.infer<typeof ScheduleListResponse>;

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
  hubTimezone: HubTimezone,
});
export type PendingBaselineItem = z.infer<typeof PendingBaselineItem>;
export const PendingBaselineResponse = z.object({
  items: z.array(PendingBaselineItem),
});
export type PendingBaselineResponse = z.infer<typeof PendingBaselineResponse>;

export const MyScheduleResponse = z.object({
  items: z.array(ScheduleView),
  timezone: HubTimezone.describe(
    "The member's hub zone; visit and session times are wall-clock times there",
  ),
});
export type MyScheduleResponse = z.infer<typeof MyScheduleResponse>;

/** The member picks their own skrining visit (SOP Skrining §5 langkah 1); the server owns the bookable days and times. */
export const ScreeningVisitOptions = z.object({
  doctors: z.array(z.object({ userId: z.uuid(), name: z.string() })),
  doctorUserId: z
    .uuid()
    .nullable()
    .describe("Doctor whose free times are listed; null until one is chosen"),
  location: z.string(),
  timezone: HubTimezone,
  dueAt: z.string(),
  current: ScheduleView.nullable(),
  days: z.array(z.object({ date: LocalDate, times: z.array(z.string()) })),
});
export type ScreeningVisitOptions = z.infer<typeof ScreeningVisitOptions>;

export const ScreeningVisitOptionsQuery = z.object({
  doctorUserId: z.uuid().optional(),
});
export type ScreeningVisitOptionsQuery = z.infer<
  typeof ScreeningVisitOptionsQuery
>;

export const BookScreeningVisitRequest = z.object({
  date: LocalDate,
  time: z.string().regex(/^\d{2}:\d{2}$/),
  doctorUserId: z
    .uuid()
    .optional()
    .describe("Needed for a new booking when the hub has several doctors"),
});
export type BookScreeningVisitRequest = z.infer<
  typeof BookScreeningVisitRequest
>;
