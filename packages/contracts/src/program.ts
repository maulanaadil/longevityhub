import { z } from "zod";
import { LocalDate, paginated, PaginationQuery } from "./common";
import {
  HealthStatus,
  HubTimezone,
  MealTime,
  NotificationType,
  ProgramDecision,
  Attendance,
  ProgramStatus,
  ScheduleStatus,
} from "./enums";
import { CoachRef } from "./membership";
import { ScheduleView } from "./schedules";

export const PROGRAM_WEEKS = 12;
export const PROGRAM_EXERCISES = { min: 3, max: 5 } as const;
export const PROGRAM_NUTRITION_MAX = 8;
export const COACHING_SESSION_MINUTES = 15;
/** Sesi komunitas at the hub: 1 hour education, then 1 hour group exercise. */
export const COMMUNITY_SESSION = {
  educationMinutes: 60,
  exerciseMinutes: 60,
  durationMinutes: 120,
} as const;

/** Quick picks taken from the Paspor Sehat baseline rows; the doctor may type any other item. DRAF. */
export const PROGRAM_SUGGESTIONS = {
  exercises: [
    { name: "Jalan kaki", unit: "menit" },
    { name: "Dorong tembok", unit: "kali / 30 detik" },
    { name: "Duduk berdiri", unit: "kali / 30 detik" },
    { name: "Naik turun tangga", unit: "kali" },
    { name: "Plank", unit: "detik" },
  ],
  mealUnit: "sendok / 1x makan",
  nutrition: [
    { name: "Tablet Energi", timing: "Setelah sarapan", unit: "kali" },
    { name: "Tablet Energi", timing: "Sebelum makan siang", unit: "kali" },
    { name: "Tablet Energi", timing: "Setelah makan siang", unit: "kali" },
    { name: "Prime Gel", timing: "Sebelum tidur", unit: "kali" },
  ],
} as const;

/** Choices in the program builder; values stay free text, so the doctor can write another under Lainnya. */
export const PROGRAM_OPTIONS = {
  exerciseUnits: [
    "menit",
    "kali",
    "detik",
    "kali / 30 detik",
    "set",
    "langkah",
  ],
  frequencies: [
    "Setiap hari",
    "5× seminggu",
    "3× seminggu",
    "2× seminggu",
    "1× seminggu",
  ],
  mealUnits: ["sendok / 1x makan", "piring", "porsi", "centong", "gram"],
  nutritionTimings: [
    "Sebelum sarapan",
    "Setelah sarapan",
    "Sebelum makan siang",
    "Setelah makan siang",
    "Setelah makan malam",
    "Sebelum tidur",
  ],
  nutritionUnits: ["kali", "tablet", "kapsul", "sachet", "sendok"],
} as const;

const amount = z.number().positive().max(10_000);
const unit = z.string().trim().min(1).max(40);

export const ProgramExercise = z.object({
  name: z.string().trim().min(2).max(80),
  amount,
  unit,
  frequency: z
    .string()
    .trim()
    .max(60)
    .optional()
    .describe("How often, e.g. setiap hari or 3x seminggu"),
  notes: z.string().trim().max(300).optional(),
});
export type ProgramExercise = z.infer<typeof ProgramExercise>;

export const MEAL_FOODS_MAX = 6;
export const MEAL_WATER_MAX_LITRES = 3;

export const MealFood = z
  .object({
    name: z.string().trim().min(2, "Tulis nama makanan").max(80),
    amount: amount.optional(),
    unit: unit.optional(),
  })
  .refine((f) => (f.amount === undefined) === (f.unit === undefined), {
    message: "Isi jumlah dan satuan makanan bersama, atau kosongkan keduanya",
  });
export type MealFood = z.infer<typeof MealFood>;

/** `amount`/`unit` are the single portion older program versions were written with. */
export const MealPortion = z
  .object({
    amount: amount.optional(),
    unit: unit.optional(),
    foods: z.array(MealFood).max(MEAL_FOODS_MAX).optional(),
    waterLitres: z
      .number()
      .positive()
      .max(MEAL_WATER_MAX_LITRES, `Air maksimal ${MEAL_WATER_MAX_LITRES} liter`)
      .optional(),
  })
  .refine((p) => (p.amount === undefined) === (p.unit === undefined), {
    message: "Isi jumlah dan satuan porsi bersama, atau kosongkan keduanya",
  })
  .refine(
    (p) =>
      p.amount !== undefined || p.foods?.length || p.waterLitres !== undefined,
    { message: "Isi makanan atau air, atau kosongkan waktu makan ini" },
  );

/** Portions depend on the member, so the doctor sets only the meals that need one. */
export const ProgramMealPattern = z.object({
  portions: z.object({
    PAGI: MealPortion.optional(),
    SIANG: MealPortion.optional(),
    MALAM: MealPortion.optional(),
  }),
  notes: z.string().trim().max(500).optional(),
});
export type ProgramMealPattern = z.infer<typeof ProgramMealPattern>;

export const ProgramNutrition = z.object({
  name: z.string().trim().min(2).max(80),
  timing: z.string().trim().min(2).max(60),
  amount,
  unit,
});
export type ProgramNutrition = z.infer<typeof ProgramNutrition>;

/** The program the doctor builds from the baseline layout: 3–5 exercises, optional pola makan and nutrisi khusus. */
export const ProgramContent = z.object({
  exercises: z
    .array(ProgramExercise)
    .min(PROGRAM_EXERCISES.min, "Isi minimal 3 latihan")
    .max(PROGRAM_EXERCISES.max, "Maksimal 5 latihan"),
  mealPattern: ProgramMealPattern.default({ portions: {} }),
  nutrition: z.array(ProgramNutrition).max(PROGRAM_NUTRITION_MAX),
  notes: z.string().trim().max(1000).optional(),
});
export type ProgramContent = z.infer<typeof ProgramContent>;

export const MEAL_TIMES = MealTime.options;

export const ProgramVersionView = z.object({
  version: z.number().int(),
  content: ProgramContent,
  author: CoachRef,
  createdAt: z.string(),
  decision: z
    .object({
      decision: ProgramDecision,
      reason: z.string().nullable(),
      decidedAt: z.string(),
    })
    .nullable(),
});
export type ProgramVersionView = z.infer<typeof ProgramVersionView>;

export const ProgramRoundView = z.object({
  version: z.number().int(),
  sentAt: z.string(),
  decision: ProgramDecision.nullable(),
  decidedAt: z.string().nullable(),
});
export type ProgramRoundView = z.infer<typeof ProgramRoundView>;

export const ProgramView = z.object({
  programId: z.uuid(),
  profileId: z.uuid(),
  status: ProgramStatus,
  orderedAt: z.string(),
  coach: CoachRef.nullable(),
  coachChosenAt: z.string().nullable(),
  startDate: LocalDate.nullable(),
  endDate: LocalDate.nullable(),
  scheduledAt: z.string().nullable(),
  versions: z
    .array(ProgramVersionView)
    .describe("Newest first; empty for Admin Hub, who sees the status only"),
  history: z
    .array(ProgramRoundView)
    .describe(
      "Newest first; dates and decisions only, so Admin Hub can follow the order",
    ),
});
export type ProgramView = z.infer<typeof ProgramView>;

export const ProgramDecisionRequest = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("DISETUJUI") }),
  z.object({
    decision: z.literal("DITOLAK"),
    reason: z
      .string()
      .trim()
      .min(10, "Tuliskan alasan minimal 10 karakter")
      .max(1000),
  }),
]);
export type ProgramDecisionRequest = z.infer<typeof ProgramDecisionRequest>;

export const ChooseCoachRequest = z.object({ coachUserId: z.uuid() });
export type ChooseCoachRequest = z.infer<typeof ChooseCoachRequest>;

/** Hub coaches for the member's choice: names only. */
export const ProgramCoachOptions = z.object({
  items: z.array(CoachRef),
});
export type ProgramCoachOptions = z.infer<typeof ProgramCoachOptions>;

export const ProgramQueueQuery = PaginationQuery.extend({
  status: ProgramStatus.optional().describe(
    "Omit for the actor's default: doctors see orders and revisions, Admin Hub sees MENUNGGU_JADWAL",
  ),
});
export type ProgramQueueQuery = z.infer<typeof ProgramQueueQuery>;

export const ProgramQueueItem = z.object({
  programId: z.uuid(),
  profileId: z.uuid(),
  fullName: z.string(),
  memberNumber: z.string().nullable(),
  hubId: z.uuid(),
  hubName: z.string().nullable(),
  status: ProgramStatus,
  orderedAt: z.string(),
  updatedAt: z.string(),
  healthStatus: HealthStatus.nullable(),
  coach: CoachRef.nullable(),
  membershipActive: z.boolean(),
  rejectionReason: z
    .string()
    .nullable()
    .describe("The member's latest reason when PERLU_REVISI; doctors only"),
});
export type ProgramQueueItem = z.infer<typeof ProgramQueueItem>;
export const ProgramQueueResponse = paginated(ProgramQueueItem);
export type ProgramQueueResponse = z.infer<typeof ProgramQueueResponse>;

export const ImplementationRequest = z.object({
  startDate: LocalDate,
});
export type ImplementationRequest = z.infer<typeof ImplementationRequest>;

export const COMMUNITY_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export const CommunityImageUploadRequest = z.object({
  hubId: z
    .uuid()
    .optional()
    .describe("Needed when the actor works in more than one hub"),
  contentType: z.enum(["image/jpeg", "image/png"]),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(COMMUNITY_IMAGE_MAX_BYTES, "Gambar maksimal 5 MB"),
});
export type CommunityImageUploadRequest = z.infer<
  typeof CommunityImageUploadRequest
>;

export const CommunityImageUploadResponse = z.object({
  imageId: z.uuid(),
  uploadUrl: z.string(),
  method: z
    .enum(["PUT", "POST"])
    .describe("PUT on GCS, POST on the local emulator"),
  headers: z.record(z.string(), z.string()),
  expiresAt: z.string(),
});
export type CommunityImageUploadResponse = z.infer<
  typeof CommunityImageUploadResponse
>;

const communitySessionFields = {
  location: z.string().trim().min(2).max(200),
  educationTopic: z.string().trim().min(3).max(200),
  exerciseFocus: z.string().trim().min(3).max(200),
  notes: z.string().trim().max(1000),
  imageId: z.uuid(),
};

export const CreateCommunityEventRequest = z.object({
  hubId: z
    .uuid()
    .optional()
    .describe("Needed when the actor works in more than one hub"),
  startsAt: z.iso.datetime({ offset: true }),
  location: communitySessionFields.location.optional(),
  educationTopic: communitySessionFields.educationTopic,
  exerciseFocus: communitySessionFields.exerciseFocus,
  repeatWeeks: z
    .number()
    .int()
    .min(1)
    .max(PROGRAM_WEEKS)
    .default(1)
    .describe("Creates one session per week at the same time"),
  notes: communitySessionFields.notes.optional(),
  imageId: communitySessionFields.imageId
    .optional()
    .describe("Applies to every session in the series"),
});
export type CreateCommunityEventRequest = z.input<
  typeof CreateCommunityEventRequest
>;

/** Edits one session before it starts; every enrolled member is notified. */
export const UpdateCommunityEventRequest = z
  .object({
    startsAt: z.iso
      .datetime({ offset: true })
      .optional()
      .describe("Must stay inside the same hub week, so enrolment holds"),
    location: communitySessionFields.location.optional(),
    educationTopic: communitySessionFields.educationTopic.optional(),
    exerciseFocus: communitySessionFields.exerciseFocus.optional(),
    notes: communitySessionFields.notes.nullable().optional(),
    imageId: communitySessionFields.imageId.nullable().optional(),
  })
  .refine((v) => Object.values(v).some((f) => f !== undefined), {
    message: "Tidak ada perubahan untuk disimpan",
  });
export type UpdateCommunityEventRequest = z.infer<
  typeof UpdateCommunityEventRequest
>;

export const ATTENDANCE_LABEL: Record<Attendance, string> = {
  HADIR: "Hadir",
  TIDAK_HADIR: "Tidak hadir",
  IZIN: "Izin",
};

export const CommunityParticipant = z.object({
  profileId: z.uuid(),
  fullName: z.string(),
  memberNumber: z.string().nullable(),
  assignedAt: z.string(),
  attendance: Attendance.nullable(),
  attendanceRecordedAt: z.string().nullable(),
});

export const CommunityEventView = z.object({
  eventId: z.uuid(),
  seriesId: z.uuid(),
  hubId: z.uuid(),
  startsAt: z.string(),
  durationMinutes: z.number().int(),
  educationMinutes: z.number().int(),
  exerciseMinutes: z.number().int(),
  location: z.string(),
  educationTopic: z.string(),
  exerciseFocus: z.string(),
  notes: z.string().nullable(),
  imageUrl: z
    .string()
    .nullable()
    .describe("Short-lived signed URL; null when the session has no image"),
  status: ScheduleStatus,
  editable: z
    .boolean()
    .describe("Staff may still edit: scheduled and not yet started"),
  participantCount: z.number().int(),
  participants: z
    .array(CommunityParticipant)
    .describe("Staff only; empty for members"),
  attendanceLocksAt: z
    .string()
    .describe(
      "Midnight after the session day in hub time; Health Coaches record attendance until then, Admin Hub later",
    ),
  myAttendance: Attendance.nullable()
    .optional()
    .describe("The signed-in member's own attendance"),
  createdAt: z.string(),
});
export type CommunityEventView = z.infer<typeof CommunityEventView>;

export const CommunityEventListQuery = z.object({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  hubId: z.uuid().optional(),
});
export type CommunityEventListQuery = z.infer<typeof CommunityEventListQuery>;
export const CommunityEventListResponse = z.object({
  items: z.array(CommunityEventView),
});
export type CommunityEventListResponse = z.infer<
  typeof CommunityEventListResponse
>;

export const RecordAttendanceRequest = z.object({
  items: z
    .array(z.object({ profileId: z.uuid(), attendance: Attendance }))
    .min(1)
    .max(200),
});
export type RecordAttendanceRequest = z.infer<typeof RecordAttendanceRequest>;

/** Weekly 1:1 with the chosen Health Coach, booked by the member, one per program week. */
export const CoachingOptions = z.object({
  coach: CoachRef,
  timezone: HubTimezone,
  durationMinutes: z.number().int(),
  startDate: LocalDate,
  endDate: LocalDate,
  weeks: z.array(
    z.object({
      week: z.number().int(),
      startDate: LocalDate,
      endDate: LocalDate,
      session: ScheduleView.nullable(),
    }),
  ),
  days: z.array(
    z.object({
      date: LocalDate,
      week: z.number().int(),
      times: z.array(z.string()),
    }),
  ),
});
export type CoachingOptions = z.infer<typeof CoachingOptions>;

export const BookCoachingRequest = z.object({
  date: LocalDate,
  time: z.string().regex(/^\d{2}:\d{2}$/),
});
export type BookCoachingRequest = z.infer<typeof BookCoachingRequest>;

export const NotificationTarget = z.object({
  kind: z.enum(["PROGRAM", "COMMUNITY_EVENT"]),
  id: z.uuid(),
});
export type NotificationTarget = z.infer<typeof NotificationTarget>;

export const NotificationView = z.object({
  notificationId: z.uuid(),
  type: NotificationType,
  title: z.string(),
  body: z.string(),
  target: NotificationTarget.nullable(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export type NotificationView = z.infer<typeof NotificationView>;

export const NotificationListResponse = z.object({
  items: z.array(NotificationView),
  unreadCount: z.number().int(),
});
export type NotificationListResponse = z.infer<typeof NotificationListResponse>;

export const MarkNotificationsReadRequest = z.object({
  notificationIds: z
    .array(z.uuid())
    .max(100)
    .optional()
    .describe("Omit to mark everything read"),
});
export type MarkNotificationsReadRequest = z.infer<
  typeof MarkNotificationsReadRequest
>;

export const RegisterDeviceRequest = z.object({
  token: z
    .string()
    .max(200)
    .regex(/^Expo(nent)?PushToken\[.+\]$/, "Token push Expo tidak valid"),
  platform: z.enum(["ios", "android"]),
});
export type RegisterDeviceRequest = z.infer<typeof RegisterDeviceRequest>;
