import { and, asc, desc, eq, gt, inArray, isNotNull, ne } from "drizzle-orm";
import {
  agreementsComplete,
  type ErrorCode,
  eligibilityOf,
  HubTimezone,
  type AgreementRecordView,
  type InvoiceView,
  type MembershipView,
  REQUIRED_REGISTRATION_DOCUMENTS,
  type PaymentInstructions,
  type ProfileView,
  type ProgramView,
  type RegistrationDocumentView,
  type ScreeningView,
} from "@repo/contracts";
import {
  AppError,
  hubScope,
  localDate,
  uuidv7,
  type ActionContext,
  type BusinessCalendar,
  type Db,
  type DbOrTx,
  type InternalClient,
  type Logger,
  type Principal,
} from "@repo/service-kit";
import type { StorageDriver } from "@repo/storage";
import { agreements } from "../modules/agreements/schema";
import type { MidtransGateway } from "../modules/invoices/midtrans";
import { auditLog, hubRefs } from "../db/schema";
import {
  invoices,
  midtransTransactions,
  paymentProofs,
} from "../modules/invoices/schema";
import { memberships } from "../modules/membership/schema";
import { passports } from "../modules/passport/schema";
import {
  profiles,
  registrationDocuments,
} from "../modules/registration/schema";
import { programs, programVersions } from "../modules/program/schema";
import { screenings } from "../modules/screening/schema";

export const SERVICE = "member-service";

export interface MemberDeps {
  db: Db;
  calendar: BusinessCalendar;
  screeningSlaDays: number;
  paymentVerificationSlaDays: number;
  baselineSlaDays: number;
  paymentInstructions: PaymentInstructions;
  storage: StorageDriver;
  identity: { client: InternalClient; baseUrl: string } | null;
  midtrans: MidtransGateway | null;
  logger: Logger;
}

export type ProfileRow = typeof profiles.$inferSelect;
export type ScreeningRow = typeof screenings.$inferSelect;
export type ProgramRow = typeof programs.$inferSelect;

export const programView = async (
  db: DbOrTx,
  p: ProgramRow,
  { content = true } = {},
): Promise<ProgramView> => {
  const versions = await db
    .select()
    .from(programVersions)
    .where(eq(programVersions.programId, p.id))
    .orderBy(desc(programVersions.version));
  return {
    programId: p.id,
    profileId: p.profileId,
    status: p.status,
    orderedAt: p.orderedAt.toISOString(),
    coach:
      p.coachUserId && p.coachName
        ? { userId: p.coachUserId, name: p.coachName }
        : null,
    coachChosenAt: p.coachChosenAt?.toISOString() ?? null,
    startDate: p.startDate,
    endDate: p.endDate,
    scheduledAt: p.scheduledAt?.toISOString() ?? null,
    versions: (content ? versions : []).map((v) => ({
      version: v.version,
      content: {
        exercises: v.exercises,
        mealPattern: v.mealPattern,
        nutrition: v.nutrition,
        ...(v.notes ? { notes: v.notes } : {}),
      },
      author: { userId: v.createdBy, name: v.createdByName },
      createdAt: v.createdAt.toISOString(),
      decision: v.decision
        ? {
            decision: v.decision,
            reason: v.rejectionReason,
            decidedAt: v.decidedAt!.toISOString(),
          }
        : null,
    })),
    history: versions.map((v) => ({
      version: v.version,
      sentAt: v.createdAt.toISOString(),
      decision: v.decision,
      decidedAt: v.decidedAt?.toISOString() ?? null,
    })),
  };
};

export const staffName = async (deps: MemberDeps, userId: string) => {
  if (!deps.identity) return "Petugas";
  const me = await deps.identity
    .client<{ name?: string | null; email?: string | null }>(
      `${deps.identity.baseUrl}/internal/users/${userId}`,
    )
    .catch(() => ({ name: null, email: null }));
  return me.name ?? me.email ?? "Petugas";
};

export const getHub = async (db: DbOrTx, hubId: string) => {
  const [h] = await db.select().from(hubRefs).where(eq(hubRefs.hubId, hubId));
  return h;
};

/** A hub not yet replicated into hub_ref uses WIB, the identity-service default. */
export const hubTimezoneOf = (timezone: string | null | undefined) =>
  HubTimezone.parse(timezone ?? "Asia/Jakarta");

export const getProfile = async (
  db: DbOrTx,
  id: string,
  opts: { lock?: boolean } = {},
) => {
  const q = db.select().from(profiles).where(eq(profiles.id, id));
  const [p] = opts.lock ? await q.for("update") : await q;
  if (!p) throw new AppError("REGISTRATION_NOT_FOUND");
  return p;
};

/** Staff only see members of their own hubs (X-R01); others get 404 so existence does not leak. */
export const assertSameHub = (
  actor: Principal,
  hubId: string,
  notFound: Extract<ErrorCode, `${string}_NOT_FOUND`>,
) => {
  const scope = hubScope(actor);
  if (scope && !scope.includes(hubId)) throw new AppError(notFound);
};

export const screeningView = (s: ScreeningRow): ScreeningView => ({
  screeningId: s.id,
  status: s.status,
  dueAt: s.dueAt.toISOString(),
  overdue: s.status === "MENUNGGU_SKRINING" && s.dueAt.getTime() < Date.now(),
  healthInfoSubmitted: !!s.healthInfoSubmittedAt,
  healthInfo: s.healthInfoSubmittedAt
    ? {
        complaintsGoals: s.complaintsGoals ?? "",
        medicalHistory: s.medicalHistory ?? "",
        medicationsAllergies: s.medicationsAllergies ?? "",
        activityLimitations: s.activityLimitations ?? "",
        redFlags: s.redFlags ?? [],
        submittedAt: s.healthInfoSubmittedAt.toISOString(),
      }
    : null,
  anamnesis: s.anamnesisComplaintsGoals
    ? {
        complaintsGoals: s.anamnesisComplaintsGoals,
        relevantHistory: s.anamnesisRelevantHistory ?? "",
        medicationsAllergies: s.anamnesisMedicationsAllergies ?? "",
      }
    : null,
  examination: s.examination,
  clinicalAssessment: s.clinicalAssessment,
  healthStatus: s.healthStatus,
  directive: s.directive,
  directiveNotes: s.directiveNotes,
  location: s.location,
  eligibility:
    s.healthStatus && s.directive
      ? eligibilityOf(s.healthStatus, s.directive)
      : null,
  doctorId: s.doctorId,
  decidedAt: s.decidedAt?.toISOString() ?? null,
  createdAt: s.createdAt.toISOString(),
});

export type InvoiceRow = typeof invoices.$inferSelect;
type ProofRow = typeof paymentProofs.$inferSelect;
type CheckoutRow = Pick<
  typeof midtransTransactions.$inferSelect,
  "orderId" | "expiresAt" | "paymentType"
>;

export const invoiceView = (
  inv: InvoiceRow,
  proofs: ProofRow[],
  checkout: CheckoutRow | null = null,
): InvoiceView => ({
  invoiceId: inv.id,
  invoiceNumber: inv.invoiceNumber,
  profileId: inv.profileId,
  status: inv.status,
  packageId: inv.packageId,
  packageCode: inv.packageCode,
  packageName: inv.packageName,
  period: inv.period,
  price: inv.price,
  discountPercent: inv.discountPercent,
  total: inv.total,
  createdAt: inv.createdAt.toISOString(),
  paidAt: inv.paidAt?.toISOString() ?? null,
  paymentMethod: inv.paymentMethod,
  onlinePayment:
    inv.status === "MENUNGGU_PEMBAYARAN" && checkout
      ? {
          orderId: checkout.orderId,
          expiresAt: checkout.expiresAt.toISOString(),
          paymentType: checkout.paymentType,
        }
      : null,
  verificationDueAt: inv.verificationDueAt?.toISOString() ?? null,
  overdue:
    inv.status === "MENUNGGU_VERIFIKASI" &&
    !!inv.verificationDueAt &&
    inv.verificationDueAt.getTime() < Date.now(),
  proofs: proofs
    .filter((p) => p.invoiceId === inv.id && p.uploadedAt)
    .sort((a, b) => b.uploadedAt!.getTime() - a.uploadedAt!.getTime())
    .map((p) => ({
      proofId: p.id,
      status: p.status,
      fileName: p.fileName,
      contentType: p.contentType,
      uploadedAt: p.uploadedAt!.toISOString(),
      rejectionReason: p.rejectionReason,
      reviewedAt: p.reviewedAt?.toISOString() ?? null,
    })),
  paymentInstructions: inv.paymentInstructions,
});

export const uploadedProofs = (db: DbOrTx, invoiceIds: string[]) =>
  invoiceIds.length
    ? db
        .select()
        .from(paymentProofs)
        .where(
          and(
            inArray(paymentProofs.invoiceId, invoiceIds),
            isNotNull(paymentProofs.uploadedAt),
          ),
        )
    : Promise.resolve([]);

/** The newest checkout the member can still pay; older open ones stay payable but are not offered. */
export const openCheckout = async (db: DbOrTx, invoiceId: string) => {
  const [row] = await db
    .select({
      orderId: midtransTransactions.orderId,
      expiresAt: midtransTransactions.expiresAt,
      paymentType: midtransTransactions.paymentType,
    })
    .from(midtransTransactions)
    .where(
      and(
        eq(midtransTransactions.invoiceId, invoiceId),
        eq(midtransTransactions.status, "MENUNGGU"),
        isNotNull(midtransTransactions.snapToken),
        gt(midtransTransactions.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(midtransTransactions.createdAt))
    .limit(1);
  return row ?? null;
};

export const loadInvoiceView = async (db: DbOrTx, inv: InvoiceRow) =>
  invoiceView(
    inv,
    await uploadedProofs(db, [inv.id]),
    await openCheckout(db, inv.id),
  );

const currentInvoice = async (db: DbOrTx, profileId: string) => {
  const [inv] = await db
    .select()
    .from(invoices)
    .where(
      and(eq(invoices.profileId, profileId), ne(invoices.status, "DIBATALKAN")),
    )
    .orderBy(desc(invoices.createdAt))
    .limit(1);
  return inv ? loadInvoiceView(db, inv) : null;
};

export const membershipView = (
  m: typeof memberships.$inferSelect,
  passport: typeof passports.$inferSelect,
  timezone: string,
): MembershipView => ({
  membershipId: m.id,
  status: localDate(new Date(), timezone) <= m.endDate ? "AKTIF" : "BERAKHIR",
  packageName: m.packageName,
  period: m.period,
  startDate: m.startDate,
  endDate: m.endDate,
  coach:
    m.coachUserId && m.coachName
      ? { userId: m.coachUserId, name: m.coachName }
      : null,
  passportId: passport.id,
  passportNumber: passport.passportNumber,
  issuedAt: passport.issuedAt.toISOString(),
  onboardingCompletedAt: m.onboardingCompletedAt?.toISOString() ?? null,
});

const currentMembership = async (
  db: DbOrTx,
  profileId: string,
  timezone: string,
) => {
  const [row] = await db
    .select({ m: memberships, passport: passports })
    .from(memberships)
    .innerJoin(passports, eq(passports.membershipId, memberships.id))
    .where(eq(memberships.profileId, profileId))
    .orderBy(desc(memberships.startDate), desc(memberships.createdAt))
    .limit(1);
  return row ? membershipView(row.m, row.passport, timezone) : null;
};

/** Latest decision per document type; older rows stay as history. */
export const latestAgreements = async (
  db: DbOrTx,
  profileId: string,
): Promise<AgreementRecordView[]> => {
  const rows = await db
    .selectDistinctOn([agreements.type])
    .from(agreements)
    .where(eq(agreements.profileId, profileId))
    .orderBy(asc(agreements.type), desc(agreements.decidedAt));
  return rows.map((r) => ({
    type: r.type,
    version: r.version,
    accepted: r.accepted,
    items: r.items,
    notes: r.notes,
    decidedAt: r.decidedAt.toISOString(),
  }));
};

/** Latest confirmed upload per document type. */
export const latestDocuments = async (
  db: DbOrTx,
  profileId: string,
): Promise<RegistrationDocumentView[]> => {
  const rows = await db
    .selectDistinctOn([registrationDocuments.type])
    .from(registrationDocuments)
    .where(
      and(
        eq(registrationDocuments.profileId, profileId),
        isNotNull(registrationDocuments.uploadedAt),
      ),
    )
    .orderBy(
      asc(registrationDocuments.type),
      desc(registrationDocuments.uploadedAt),
    );
  return rows.map((d) => ({
    documentId: d.id,
    type: d.type,
    fileName: d.fileName,
    contentType: d.contentType,
    uploadedAt: d.uploadedAt!.toISOString(),
    downloadUrl: null,
  }));
};

export const documentsComplete = (documents: { type: string }[]) =>
  REQUIRED_REGISTRATION_DOCUMENTS.every((type) =>
    documents.some((d) => d.type === type),
  );

export const passportDataComplete = (p: ProfileRow) =>
  !!(
    p.address &&
    p.communicationPreference &&
    p.emergencyContactName &&
    p.emergencyContactRelationship &&
    p.emergencyContactPhone
  );

/** UU PDP: only Admin Hub, who identifies the KTP, sees the full NIK; everyone else gets the first and last four digits. */
export const maskNik = (nik: string | null) =>
  nik && `${nik.slice(0, 4)}${"*".repeat(nik.length - 8)}${nik.slice(-4)}`;

export const profileView = async (
  db: DbOrTx,
  p: ProfileRow,
  { fullNik = false } = {},
): Promise<ProfileView> => {
  const hub = await getHub(db, p.hubId);
  const [screening] = await db
    .select()
    .from(screenings)
    .where(eq(screenings.profileId, p.id));
  const records = await latestAgreements(db, p.id);
  const documents = await latestDocuments(db, p.id);
  const [program] = await db
    .select()
    .from(programs)
    .where(eq(programs.profileId, p.id));
  return {
    profileId: p.id,
    userId: p.userId,
    status: p.status,
    memberNumber: p.memberNumber,
    hubId: p.hubId,
    hubName: hub?.name ?? null,
    hubTimezone: hubTimezoneOf(hub?.timezone),
    fullName: p.fullName,
    birthDate: p.birthDate,
    sex: p.sex,
    phone: p.phone,
    createdAt: p.createdAt.toISOString(),
    verifiedAt: p.verifiedAt?.toISOString() ?? null,
    rejectionReason: p.rejectionReason,
    reappliedAt: p.reappliedAt?.toISOString() ?? null,
    documents,
    documentsComplete: documentsComplete(documents),
    nik: fullNik ? p.nik : maskNik(p.nik),
    motivationNote: p.motivationNote,
    screening: screening ? screeningView(screening) : null,
    agreements: records,
    agreementsComplete: agreementsComplete(records),
    invoice: await currentInvoice(db, p.id),
    address: p.address,
    communicationPreference: p.communicationPreference,
    emergencyContact:
      p.emergencyContactName &&
      p.emergencyContactRelationship &&
      p.emergencyContactPhone
        ? {
            name: p.emergencyContactName,
            relationship: p.emergencyContactRelationship,
            phone: p.emergencyContactPhone,
          }
        : null,
    passportDataComplete: passportDataComplete(p),
    membership: await currentMembership(db, p.id, hubTimezoneOf(hub?.timezone)),
    program: program ? await programView(db, program) : null,
  };
};

/** Clinical details and the program body stay with the doctor (SOP Skrining: rekam skrining dibatasi sesuai kewenangan); Admin Hub sees status only. */
export const withoutClinicalNotes = (view: ProfileView): ProfileView => ({
  ...view,
  screening: view.screening && {
    ...view.screening,
    healthInfo: null,
    anamnesis: null,
    examination: null,
    clinicalAssessment: null,
    directiveNotes: null,
  },
  program: view.program && { ...view.program, versions: [] },
});

export const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

export const cursorOffset = (cursor: string | undefined) =>
  cursor ? Number.parseInt(cursor, 10) || 0 : 0;

export const recordAudit = (
  tx: DbOrTx,
  ctx: ActionContext,
  entry: {
    action: string;
    entity: string;
    entityId: string;
    hubId?: string;
    before?: unknown;
    after?: unknown;
    reason?: string;
  },
) =>
  tx.insert(auditLog).values({
    id: uuidv7(),
    source: ctx.source,
    actorUserId: ctx.actorUserId,
    actorRole: ctx.actorRole,
    requestId: ctx.requestId ?? null,
    ...entry,
  });
