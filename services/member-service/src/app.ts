import { createRoute, z } from "@hono/zod-openapi";
import {
  BaselineDomain,
  BaselineView,
  RecordBaselineRequest,
  CompleteOnboardingRequest,
  CreateScheduleRequest,
  MyScheduleResponse,
  BookScreeningVisitRequest,
  ScreeningVisitOptions,
  ScreeningVisitOptionsQuery,
  PendingBaselineResponse,
  ScheduleListQuery,
  ScheduleListResponse,
  ScheduleView,
  UpdateScheduleRequest,
  VerifyRegistrationRequest,
  AssignParticipantsRequest,
  BookCoachingRequest,
  ChooseCoachRequest,
  CoachingOptions,
  CoachListResponse,
  CommunityCandidateResponse,
  CommunityEventListQuery,
  CommunityEventListResponse,
  CommunityEventView,
  CreateCommunityEventRequest,
  ImplementationRequest,
  MarkNotificationsReadRequest,
  NotificationListResponse,
  ProgramCoachOptions,
  ProgramContent,
  ProgramDecisionRequest,
  ProgramDetailView,
  ProgramQueueQuery,
  ProgramQueueResponse,
  ProgramView,
  RegisterDeviceRequest,
  CreateInvoiceRequest,
  PassportDataRequest,
  PassportPrintView,
  DecideScreeningRequest,
  DocumentUploadRequest,
  DocumentUploadResponse,
  InvoiceQueueQuery,
  InvoiceQueueResponse,
  InvoiceView,
  ProofUploadRequest,
  ProofUploadResponse,
  RejectProofRequest,
  StaffInvoiceView,
  SubmitAgreementsRequest,
  PackageInput,
  PackageListQuery,
  PackageListResponse,
  PackageView,
  HealthInfoRequest,
  ProfileView,
  RegisterProfileRequest,
  RegistrationQueueQuery,
  RegistrationQueueResponse,
  RejectRequest,
  ScreeningDetailView,
  ScreeningQueueQuery,
  ScreeningQueueResponse,
  ScreeningView,
} from "@repo/contracts";
import {
  actionContext,
  authenticate,
  bearerSecurity,
  createJwtVerifier,
  createService,
  errorResponses,
  getPrincipal,
  hasAnyRole,
  jsonBody,
  jsonContent,
  requireRoles,
  type JwtVerifier,
} from "@repo/service-kit";
import { SERVICE, type MemberDeps } from "./services/data";
import { submitAgreements } from "./services/agreements";
import * as documents from "./services/documents";
import * as baseline from "./services/baseline";
import * as billing from "./services/invoices";
import * as membership from "./services/membership";
import * as scheduling from "./services/schedules";
import * as catalogue from "./services/packages";
import * as coaching from "./services/coaching";
import * as community from "./services/community";
import * as inbox from "./services/notifications";
import * as programs from "./services/programs";
import * as registration from "./services/registration";
import * as screening from "./services/screening";

export interface MemberAppDeps extends MemberDeps {
  verifier: JwtVerifier;
  docs: boolean;
}

export const createVerifier = (opts: {
  issuer: string;
  audience: string;
  jwksUrl: string;
}) =>
  createJwtVerifier({
    issuer: opts.issuer,
    audience: opts.audience,
    jwksUrl: opts.jwksUrl,
  });

const ProfileParam = z.object({ profileId: z.uuid() });
const ScreeningParam = z.object({ screeningId: z.uuid() });
const PackageParam = z.object({ packageId: z.uuid() });
const InvoiceParam = z.object({ invoiceId: z.uuid() });
const PassportParam = z.object({ passportId: z.uuid() });
const ScheduleParam = z.object({ scheduleId: z.uuid() });
const ProofParam = InvoiceParam.extend({ proofId: z.uuid() });
const DocumentParam = z.object({ documentId: z.uuid() });
const BaselineParam = ProfileParam.extend({ domain: BaselineDomain });
const ProgramParam = z.object({ programId: z.uuid() });
const EventParam = z.object({ eventId: z.uuid() });
const ParticipantParam = EventParam.extend({ profileId: z.uuid() });

export const buildApp = (deps: MemberAppDeps) => {
  const app = createService({
    name: SERVICE,
    logger: deps.logger,
    docs: deps.docs,
    ready: async () => {
      await deps.db.execute("select 1");
    },
  });
  const ctx = (c: Parameters<typeof actionContext>[0]) =>
    actionContext(c, SERVICE);
  const memberOnly = requireRoles("MEMBER");
  const hubAdmins = requireRoles("ADMIN_CRM", "HUB_LEAD", "SUPER_ADMIN_IT");
  const doctors = requireRoles("DOKTER");
  const schedulers = requireRoles(
    "ADMIN_CRM",
    "HUB_LEAD",
    "SUPER_ADMIN_IT",
    "HEALTH_COACH",
  );
  const packageAdmins = requireRoles("SUPER_ADMIN_IT");
  const baselineStaff = requireRoles("HEALTH_COACH", "DOKTER");
  const coaches = requireRoles("HEALTH_COACH");
  const programStaff = requireRoles(
    "DOKTER",
    "ADMIN_CRM",
    "HUB_LEAD",
    "SUPER_ADMIN_IT",
    "HEALTH_COACH",
  );
  const seesInactivePackages = (c: Parameters<typeof getPrincipal>[0]) =>
    hasAnyRole(getPrincipal(c), ["SUPER_ADMIN_IT"]);

  app.use("/v1/*", authenticate(deps.verifier));

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/registration",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "Submit the onboarding data; the member becomes Calon Member",
      request: jsonBody(RegisterProfileRequest),
      responses: { 201: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await registration.register(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json"),
        ),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/registration",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(await registration.getMine(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/registration/documents/upload-url",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Short-lived URL to upload the KTP photo or the motivation video while waiting for verification",
      request: jsonBody(DocumentUploadRequest),
      responses: {
        201: jsonContent(DocumentUploadResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await documents.createDocumentUpload(
          deps,
          getPrincipal(c).userId,
          c.req.valid("json"),
        ),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/registration/documents/{documentId}/confirm",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: { params: DocumentParam },
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await documents.confirmDocument(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("param").documentId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/registration/reapply",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await registration.reapply(deps, ctx(c), getPrincipal(c).userId),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/v1/me/screening/health-info",
      tags: ["screening"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "Member's initial health information for the first screening",
      request: jsonBody(HealthInfoRequest),
      responses: { 200: jsonContent(ScreeningView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await screening.submitHealthInfo(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/agreements",
      tags: ["agreements"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Accept hak & kewajiban and consents (after an eligible screening); appends a new decision per document",
      request: jsonBody(SubmitAgreementsRequest),
      responses: { 201: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await submitAgreements(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json"),
        ),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/registrations",
      tags: ["verification"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      summary: "Verification queue of the actor's hubs (oldest first)",
      request: { query: RegistrationQueueQuery },
      responses: {
        200: jsonContent(RegistrationQueueResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await registration.listQueue(
          deps,
          getPrincipal(c),
          c.req.valid("query"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/registrations/{profileId}",
      tags: ["verification"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      request: { params: ProfileParam },
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await registration.getForStaff(
          deps,
          getPrincipal(c),
          c.req.valid("param").profileId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/registrations/{profileId}/verify",
      tags: ["verification"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      summary:
        "Verify the Calon Member after reviewing the motivation video and identifying the KTP: issues the Member ID and opens the first screening",
      request: {
        params: ProfileParam,
        ...jsonBody(VerifyRegistrationRequest),
      },
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await registration.verify(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").profileId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/registrations/{profileId}/reject",
      tags: ["verification"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      request: { params: ProfileParam, ...jsonBody(RejectRequest) },
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await registration.reject(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").profileId,
          c.req.valid("json").reason,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/screenings",
      tags: ["screening"],
      security: bearerSecurity,
      middleware: [doctors],
      summary: "First-screening queue (earliest due date first)",
      request: { query: ScreeningQueueQuery },
      responses: {
        200: jsonContent(ScreeningQueueResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await screening.listScreenings(
          deps,
          getPrincipal(c),
          c.req.valid("query"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/screenings/{screeningId}",
      tags: ["screening"],
      security: bearerSecurity,
      middleware: [doctors],
      request: { params: ScreeningParam },
      responses: { 200: jsonContent(ScreeningDetailView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await screening.getScreening(
          deps,
          getPrincipal(c),
          c.req.valid("param").screeningId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/screenings/{screeningId}/decision",
      tags: ["screening"],
      security: bearerSecurity,
      middleware: [doctors],
      request: { params: ScreeningParam, ...jsonBody(DecideScreeningRequest) },
      responses: { 200: jsonContent(ScreeningDetailView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await screening.decide(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").screeningId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/packages",
      tags: ["packages"],
      security: bearerSecurity,
      summary:
        "Package catalogue; inactive packages only for SUPER_ADMIN_IT with includeInactive=true",
      request: { query: PackageListQuery },
      responses: { 200: jsonContent(PackageListResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await catalogue.listPackages(deps, {
          includeInactive:
            !!c.req.valid("query").includeInactive && seesInactivePackages(c),
        }),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/packages/{packageId}",
      tags: ["packages"],
      security: bearerSecurity,
      request: { params: PackageParam },
      responses: { 200: jsonContent(PackageView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await catalogue.getPackage(deps, c.req.valid("param").packageId, {
          includeInactive: seesInactivePackages(c),
        }),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/packages",
      tags: ["packages"],
      security: bearerSecurity,
      middleware: [packageAdmins],
      request: jsonBody(PackageInput),
      responses: { 201: jsonContent(PackageView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await catalogue.createPackage(deps, ctx(c), c.req.valid("json")),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/v1/packages/{packageId}",
      tags: ["packages"],
      security: bearerSecurity,
      middleware: [packageAdmins],
      summary: "Replace a package and its prices",
      request: { params: PackageParam, ...jsonBody(PackageInput) },
      responses: { 200: jsonContent(PackageView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await catalogue.updatePackage(
          deps,
          ctx(c),
          c.req.valid("param").packageId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/v1/packages/{packageId}",
      tags: ["packages"],
      security: bearerSecurity,
      middleware: [packageAdmins],
      request: { params: PackageParam },
      responses: { 204: { description: "Deleted" }, ...errorResponses },
    }),
    async (c) => {
      await catalogue.deletePackage(
        deps,
        ctx(c),
        c.req.valid("param").packageId,
      );
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/invoices",
      tags: ["invoices"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Choose a package and period; issues an invoice (after an eligible screening and complete consents)",
      request: jsonBody(CreateInvoiceRequest),
      responses: { 201: jsonContent(InvoiceView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await billing.createInvoice(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json"),
        ),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/invoices/{invoiceId}/cancel",
      tags: ["invoices"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: { params: InvoiceParam },
      responses: { 200: jsonContent(InvoiceView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await billing.cancelInvoice(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("param").invoiceId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/invoices/{invoiceId}/proofs/upload-url",
      tags: ["invoices"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "Short-lived URL to upload the proof of transfer",
      request: { params: InvoiceParam, ...jsonBody(ProofUploadRequest) },
      responses: { 201: jsonContent(ProofUploadResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await billing.createProofUpload(
          deps,
          getPrincipal(c).userId,
          c.req.valid("param").invoiceId,
          c.req.valid("json"),
        ),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/invoices/{invoiceId}/proofs/{proofId}/confirm",
      tags: ["invoices"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: { params: ProofParam },
      responses: { 200: jsonContent(InvoiceView), ...errorResponses },
    }),
    async (c) => {
      const { invoiceId, proofId } = c.req.valid("param");
      return c.json(
        await billing.confirmProof(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          invoiceId,
          proofId,
        ),
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/invoices",
      tags: ["invoices"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      summary:
        "Invoice queue of the actor's hubs (default: waiting for verification)",
      request: { query: InvoiceQueueQuery },
      responses: { 200: jsonContent(InvoiceQueueResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await billing.listInvoices(deps, getPrincipal(c), c.req.valid("query")),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/invoices/{invoiceId}",
      tags: ["invoices"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      request: { params: InvoiceParam },
      responses: { 200: jsonContent(StaffInvoiceView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await billing.getStaffInvoice(
          deps,
          getPrincipal(c),
          c.req.valid("param").invoiceId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/invoices/{invoiceId}/verify",
      tags: ["invoices"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      summary: "Mark as paid; requires an uploaded proof that is still waiting",
      request: { params: InvoiceParam },
      responses: { 200: jsonContent(StaffInvoiceView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await billing.verifyInvoice(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").invoiceId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/invoices/{invoiceId}/reject-proof",
      tags: ["invoices"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      request: { params: InvoiceParam, ...jsonBody(RejectProofRequest) },
      responses: { 200: jsonContent(StaffInvoiceView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await billing.rejectProof(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").invoiceId,
          c.req.valid("json").reason,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/v1/me/passport-data",
      tags: ["membership"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Address, communication preference and emergency contact for the Paspor Sehat (needed before choosing a package)",
      request: jsonBody(PassportDataRequest),
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await membership.savePassportData(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/coaches",
      tags: ["membership"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      summary: "Health Coaches of a hub, to assign to a membership",
      request: { query: z.object({ hubId: z.uuid() }) },
      responses: { 200: jsonContent(CoachListResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await membership.listCoaches(
          deps,
          getPrincipal(c),
          c.req.valid("query").hubId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/doctors",
      tags: ["membership"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      summary: "Doctors of a hub, to run the first screening at the Hub",
      request: { query: z.object({ hubId: z.uuid() }) },
      responses: { 200: jsonContent(CoachListResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await membership.listDoctors(
          deps,
          getPrincipal(c),
          c.req.valid("query").hubId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/passports/{passportId}",
      tags: ["membership"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      summary: "Data for the printable Paspor Sehat",
      request: { params: PassportParam },
      responses: { 200: jsonContent(PassportPrintView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await membership.passportForPrint(
          deps,
          getPrincipal(c),
          c.req.valid("param").passportId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/schedules/pending-baseline",
      tags: ["schedules"],
      security: bearerSecurity,
      middleware: [schedulers],
      summary:
        "Active members without a baseline yet, with the 3-business-day due date",
      responses: {
        200: jsonContent(PendingBaselineResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(await scheduling.pendingBaselines(deps, getPrincipal(c)), 200),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/schedules",
      tags: ["schedules"],
      security: bearerSecurity,
      middleware: [schedulers],
      request: { query: ScheduleListQuery },
      responses: { 200: jsonContent(ScheduleListResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await scheduling.listSchedules(
          deps,
          getPrincipal(c),
          c.req.valid("query"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/schedules",
      tags: ["schedules"],
      security: bearerSecurity,
      middleware: [schedulers],
      summary: "Schedule a baseline, monitoring, onboarding or consultation",
      request: jsonBody(CreateScheduleRequest),
      responses: { 201: jsonContent(ScheduleView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await scheduling.createSchedule(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("json"),
        ),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/v1/schedules/{scheduleId}",
      tags: ["schedules"],
      security: bearerSecurity,
      middleware: [schedulers],
      summary: "Reschedule, complete or cancel (only while TERJADWAL)",
      request: { params: ScheduleParam, ...jsonBody(UpdateScheduleRequest) },
      responses: { 200: jsonContent(ScheduleView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await scheduling.updateSchedule(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").scheduleId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/schedules",
      tags: ["schedules"],
      security: bearerSecurity,
      middleware: [memberOnly],
      responses: { 200: jsonContent(MyScheduleResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(await scheduling.mySchedules(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/screening/visit-options",
      tags: ["schedules"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "Days, free times and doctors for the member's skrining visit",
      request: { query: ScreeningVisitOptionsQuery },
      responses: {
        200: jsonContent(ScreeningVisitOptions),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await scheduling.screeningVisitOptions(
          deps,
          getPrincipal(c).userId,
          c.req.valid("query"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/v1/me/screening/visit",
      tags: ["schedules"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Member books the skrining visit, or moves the one already booked",
      request: jsonBody(BookScreeningVisitRequest),
      responses: { 200: jsonContent(ScheduleView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await scheduling.bookScreeningVisit(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/onboarding",
      tags: ["membership"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "Member confirms the onboarding guide after activation",
      request: jsonBody(CompleteOnboardingRequest),
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await membership.completeOnboarding(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json").version,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/baseline",
      tags: ["passport"],
      security: bearerSecurity,
      middleware: [memberOnly],
      responses: { 200: jsonContent(BaselineView), ...errorResponses },
    }),
    async (c) =>
      c.json(await baseline.myBaseline(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/members/{profileId}/baseline",
      tags: ["passport"],
      security: bearerSecurity,
      middleware: [baselineStaff],
      request: { params: ProfileParam },
      responses: { 200: jsonContent(BaselineView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await baseline.getBaseline(
          deps,
          getPrincipal(c),
          c.req.valid("param").profileId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/v1/members/{profileId}/baseline/{domain}",
      tags: ["passport"],
      security: bearerSecurity,
      middleware: [baselineStaff],
      summary:
        "Record a baseline domain (SRS M1-R02); a recorded domain gets a new version with a change reason",
      request: { params: BaselineParam, ...jsonBody(RecordBaselineRequest) },
      responses: { 200: jsonContent(BaselineView), ...errorResponses },
    }),
    async (c) => {
      const { profileId, domain } = c.req.valid("param");
      return c.json(
        await baseline.recordBaseline(
          deps,
          ctx(c),
          getPrincipal(c),
          profileId,
          domain,
          c.req.valid("json"),
        ),
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/members/{profileId}/baseline/{domain}/validate",
      tags: ["passport"],
      security: bearerSecurity,
      middleware: [coaches],
      summary: "The member's Health Coach validates the latest version",
      request: { params: BaselineParam },
      responses: { 200: jsonContent(BaselineView), ...errorResponses },
    }),
    async (c) => {
      const { profileId, domain } = c.req.valid("param");
      return c.json(
        await baseline.validateBaseline(
          deps,
          ctx(c),
          getPrincipal(c),
          profileId,
          domain,
        ),
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/program",
      tags: ["program"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "The member's Order program with every version the doctor sent",
      responses: { 200: jsonContent(ProgramView), ...errorResponses },
    }),
    async (c) =>
      c.json(await programs.myProgram(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/program/decision",
      tags: ["program"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Approve the latest program, or reject it with a reason so the doctor revises it",
      request: jsonBody(ProgramDecisionRequest),
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await programs.decideProgram(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/program/coaches",
      tags: ["program"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "Health Coaches of the member's hub to choose from (names only)",
      responses: { 200: jsonContent(ProgramCoachOptions), ...errorResponses },
    }),
    async (c) =>
      c.json(await programs.coachOptions(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/v1/me/program/coach",
      tags: ["program"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "The member chooses a Health Coach after approving the program; changeable until scheduled",
      request: jsonBody(ChooseCoachRequest),
      responses: { 200: jsonContent(ProfileView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await programs.chooseCoach(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json").coachUserId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/programs",
      tags: ["program"],
      security: bearerSecurity,
      middleware: [programStaff],
      summary:
        "Order program queue: doctors see new orders and revisions, Admin Hub sees members waiting for a schedule",
      request: { query: ProgramQueueQuery },
      responses: { 200: jsonContent(ProgramQueueResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await programs.listPrograms(
          deps,
          getPrincipal(c),
          c.req.valid("query"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/programs/{programId}",
      tags: ["program"],
      security: bearerSecurity,
      middleware: [programStaff],
      request: { params: ProgramParam },
      responses: { 200: jsonContent(ProgramDetailView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await programs.programDetail(
          deps,
          getPrincipal(c),
          c.req.valid("param").programId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/programs/{programId}/versions",
      tags: ["program"],
      security: bearerSecurity,
      middleware: [doctors],
      summary:
        "Send the program (3–5 latihan, pola makan, nutrisi khusus) to the member for approval",
      request: { params: ProgramParam, ...jsonBody(ProgramContent) },
      responses: { 201: jsonContent(ProgramDetailView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await programs.submitVersion(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").programId,
          c.req.valid("json"),
        ),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/programs/{programId}/implementation",
      tags: ["program"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      summary:
        "Jadwal pelaksanaan: 12-week start date and the weekly community series; needs an active membership",
      request: { params: ProgramParam, ...jsonBody(ImplementationRequest) },
      responses: { 200: jsonContent(ProgramDetailView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await programs.scheduleImplementation(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").programId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/community-events",
      tags: ["community"],
      security: bearerSecurity,
      middleware: [schedulers],
      request: { query: CommunityEventListQuery },
      responses: {
        200: jsonContent(CommunityEventListResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await community.listEvents(deps, getPrincipal(c), c.req.valid("query")),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/community-events",
      tags: ["community"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      summary:
        "Create the weekly sesi komunitas (2 jam: 1 jam edukasi, 1 jam latihan), optionally for several weeks",
      request: jsonBody(CreateCommunityEventRequest),
      responses: {
        201: jsonContent(CommunityEventListResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await community.createEvents(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("json"),
        ),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/community-events/{eventId}",
      tags: ["community"],
      security: bearerSecurity,
      middleware: [schedulers],
      request: { params: EventParam },
      responses: { 200: jsonContent(CommunityEventView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await community.eventDetail(
          deps,
          getPrincipal(c),
          c.req.valid("param").eventId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/community-events/{eventId}/cancel",
      tags: ["community"],
      security: bearerSecurity,
      middleware: [hubAdmins],
      request: { params: EventParam },
      responses: { 200: jsonContent(CommunityEventView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await community.cancelEvent(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").eventId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/community-events/{eventId}/candidates",
      tags: ["community"],
      security: bearerSecurity,
      middleware: [schedulers],
      summary:
        "Members with a chosen coach who can join; a Health Coach sees only their own members",
      request: { params: EventParam },
      responses: {
        200: jsonContent(CommunityCandidateResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await community.candidates(
          deps,
          getPrincipal(c),
          c.req.valid("param").eventId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/community-events/{eventId}/participants",
      tags: ["community"],
      security: bearerSecurity,
      middleware: [schedulers],
      summary:
        "Admin Hub or the member's Health Coach adds members to the session",
      request: { params: EventParam, ...jsonBody(AssignParticipantsRequest) },
      responses: { 200: jsonContent(CommunityEventView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await community.assignParticipants(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").eventId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/v1/community-events/{eventId}/participants/{profileId}",
      tags: ["community"],
      security: bearerSecurity,
      middleware: [schedulers],
      request: { params: ParticipantParam },
      responses: { 200: jsonContent(CommunityEventView), ...errorResponses },
    }),
    async (c) => {
      const { eventId, profileId } = c.req.valid("param");
      return c.json(
        await community.removeParticipant(
          deps,
          ctx(c),
          getPrincipal(c),
          eventId,
          profileId,
        ),
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/community-events",
      tags: ["community"],
      security: bearerSecurity,
      middleware: [memberOnly],
      responses: {
        200: jsonContent(CommunityEventListResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(await community.myEvents(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/coaching/options",
      tags: ["coaching"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Program weeks, the booked session per week and the coach's free 15-minute slots",
      responses: { 200: jsonContent(CoachingOptions), ...errorResponses },
    }),
    async (c) =>
      c.json(await coaching.coachingOptions(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/v1/me/coaching/session",
      tags: ["coaching"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Book the week's 1:1 coaching (15 min), or move it while it is not done",
      request: jsonBody(BookCoachingRequest),
      responses: { 200: jsonContent(ScheduleView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await coaching.bookCoaching(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/notifications",
      tags: ["notifications"],
      security: bearerSecurity,
      summary: "Latest 50 notifications of the signed-in user, any role",
      responses: {
        200: jsonContent(NotificationListResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(await inbox.listMine(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/notifications/read",
      tags: ["notifications"],
      security: bearerSecurity,
      request: jsonBody(MarkNotificationsReadRequest),
      responses: {
        200: jsonContent(NotificationListResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await inbox.markRead(
          deps,
          getPrincipal(c).userId,
          c.req.valid("json").notificationIds,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/v1/me/devices",
      tags: ["notifications"],
      security: bearerSecurity,
      summary: "Register this phone's Expo push token for the signed-in user",
      request: jsonBody(RegisterDeviceRequest),
      responses: { 204: { description: "Registered" }, ...errorResponses },
    }),
    async (c) => {
      await inbox.registerDevice(
        deps,
        getPrincipal(c).userId,
        c.req.valid("json"),
      );
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/v1/me/devices",
      tags: ["notifications"],
      security: bearerSecurity,
      summary: "Forget this phone's push token, on sign-out",
      request: jsonBody(RegisterDeviceRequest.pick({ token: true })),
      responses: { 204: { description: "Removed" }, ...errorResponses },
    }),
    async (c) => {
      await inbox.unregisterDevice(
        deps,
        getPrincipal(c).userId,
        c.req.valid("json").token,
      );
      return c.body(null, 204);
    },
  );

  return app;
};
