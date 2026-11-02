import { z } from "@hono/zod-openapi";
import { BaselineDomain } from "@repo/contracts";
import { actionContext, requireRoles } from "@repo/service-kit";
import { SERVICE } from "./data";

export const ProfileParam = z.object({ profileId: z.uuid() });

export const ScreeningParam = z.object({ screeningId: z.uuid() });

export const PackageParam = z.object({ packageId: z.uuid() });

export const InvoiceParam = z.object({ invoiceId: z.uuid() });

export const PassportParam = z.object({ passportId: z.uuid() });

export const ScheduleParam = z.object({ scheduleId: z.uuid() });

export const ProofParam = InvoiceParam.extend({ proofId: z.uuid() });

export const DocumentParam = z.object({ documentId: z.uuid() });

export const BaselineParam = ProfileParam.extend({ domain: BaselineDomain });

export const ProgramParam = z.object({ programId: z.uuid() });

export const EventParam = z.object({ eventId: z.uuid() });

export const ParticipantParam = EventParam.extend({ profileId: z.uuid() });

export const ctx = (c: Parameters<typeof actionContext>[0]) =>
  actionContext(c, SERVICE);

export const memberOnly = requireRoles("MEMBER");

export const hubAdmins = requireRoles(
  "ADMIN_CRM",
  "HUB_LEAD",
  "SUPER_ADMIN_IT",
);

export const doctors = requireRoles("DOKTER");

export const schedulers = requireRoles(
  "ADMIN_CRM",
  "HUB_LEAD",
  "SUPER_ADMIN_IT",
  "HEALTH_COACH",
);

export const packageAdmins = requireRoles("SUPER_ADMIN_IT");

export const baselineStaff = requireRoles("HEALTH_COACH", "DOKTER");

export const coaches = requireRoles("HEALTH_COACH");

export const programStaff = requireRoles(
  "DOKTER",
  "ADMIN_CRM",
  "HUB_LEAD",
  "SUPER_ADMIN_IT",
  "HEALTH_COACH",
);
