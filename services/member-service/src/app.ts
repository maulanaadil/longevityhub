import { createRoute, z } from "@hono/zod-openapi";
import {
  ApproveResponse,
  ConsentTextView,
  ContactLogRequest,
  CorrectionRequestInput,
  CorrectionView,
  CreateConsentTextRequest,
  DecideCorrectionRequest,
  DocumentUploadRequest,
  DocumentUploadResponse,
  DuplicateCandidateView,
  EditableSection,
  EmergencyContactInput,
  IdentityCheckRequest,
  ProfileSummary,
  ReasonRequest,
  RecordConsentsRequest,
  RegistrationQueueQuery,
  RegistrationQueueResponse,
  RegistrationView,
  RejectRequest,
  RequestFixesRequest,
  ResetLinkResponse,
  ResolveDuplicateRequest,
  StaffRegistrationView,
  TeachBackRequest,
} from "@repo/contracts";
import {
  actionContext,
  AppError,
  authenticate,
  bearerSecurity,
  createJwtVerifier,
  createService,
  errorResponses,
  getPrincipal,
  idempotency,
  jsonBody,
  jsonContent,
  parseIfMatch,
  requireInternal,
  requireRoles,
  setEtag,
  type JwtVerifier,
} from "@repo/service-kit";
import {
  createEventConsumer,
  createOutboxPublisher,
  mountEventRoutes,
  type EventTransport,
} from "@repo/events";
import { asc, gt } from "drizzle-orm";
import { profiles } from "./db/schema";
import * as admin from "./services/admin";
import {
  buildRegistrationView,
  getProfile,
  getProfileByUser,
  SERVICE,
  type MemberDeps,
} from "./services/data";
import * as reg from "./services/registration";
import * as review from "./services/review";

export interface MemberAppDeps extends MemberDeps {
  transport: EventTransport;
  verifier: JwtVerifier;
  internalAuth: {
    mode: "google" | "dev";
    audience?: string;
    allowedCallers: string[];
  };
  docs: boolean;
  draftArchiveDays: number;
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
const STAFF_REVIEWERS = ["ADMIN_CRM", "HUB_LEAD"] as const;
const ALL_STAFF = [
  "SUPER_ADMIN_IT",
  "HUB_LEAD",
  "ADMIN_CRM",
  "DOKTER",
  "HEALTH_COACH",
  "FINANCE",
] as const;

export const buildApp = (deps: MemberAppDeps) => {
  const app = createService({
    name: SERVICE,
    logger: deps.logger,
    docs: deps.docs,
    ready: async () => {
      await deps.db.execute("select 1");
    },
  });
  const auth = authenticate(deps.verifier);
  const internalAuth = requireInternal(deps.internalAuth);
  const idem = idempotency(deps.db);
  const ctx = (c: Parameters<typeof actionContext>[0]) =>
    actionContext(c, SERVICE);
  const memberOnly = requireRoles("MEMBER");
  const reviewers = requireRoles(...STAFF_REVIEWERS);

  const publisher = createOutboxPublisher({
    db: deps.db,
    transport: deps.transport,
    topic: `${SERVICE}-events`,
    logger: deps.logger,
  });
  const consumer = createEventConsumer({
    db: deps.db,
    logger: deps.logger,
    handlers: {
      "hub.created.v1": async (tx, e) => {
        await admin.upsertHubRef(tx, e.data);
      },
      "hub.updated.v1": async (tx, e) => {
        await admin.upsertHubRef(tx, e.data);
      },
      "user.registered.v1": async (_tx, e) => {
        await admin.onUserRegistered(deps, e.data.userId);
      },
    },
  });
  mountEventRoutes(app, { internalAuth, consumer, publisher });

  app.use("/v1/*", auth);
  app.use("/v1/*", idem);

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/registration",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Create the Calon Member registration right after sign-up (idempotent)",
      responses: {
        200: jsonContent(RegistrationView),
        201: jsonContent(RegistrationView),
        ...errorResponses,
      },
    }),
    async (c) => {
      const p = getPrincipal(c);
      const prefill = await reg.identityPrefill(
        deps,
        p.userId,
        c.get("requestId"),
      );
      const { view, created } = await reg.ensureRegistration(
        deps,
        ctx(c),
        p.userId,
        prefill,
      );
      setEtag(c, view.version);
      return c.json(view, created ? 201 : 200);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/registration",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) => {
      const view = await buildRegistrationView(
        deps.db,
        await getProfileByUser(deps.db, getPrincipal(c).userId),
      );
      setEtag(c, view.version);
      return c.json(view, 200);
    },
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/v1/me/registration/sections/{section}",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Save a registration section (draft; partial validation per section)",
      request: {
        params: z.object({ section: EditableSection }),
        body: {
          content: {
            "application/json": { schema: z.record(z.string(), z.unknown()) },
          },
          required: true,
        },
      },
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) => {
      const view = await reg.updateSection(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("param").section,
        c.req.valid("json"),
        parseIfMatch(c),
      );
      setEtag(c, view.version);
      return c.json(view, 200);
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/registration/emergency-contacts",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: jsonBody(EmergencyContactInput),
      responses: { 201: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await reg.addEmergencyContact(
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
      method: "put",
      path: "/v1/me/registration/emergency-contacts/{contactId}",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: {
        params: z.object({ contactId: z.uuid() }),
        ...jsonBody(EmergencyContactInput),
      },
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await reg.updateEmergencyContact(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("param").contactId,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/v1/me/registration/emergency-contacts/{contactId}",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: { params: z.object({ contactId: z.uuid() }) },
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await reg.removeEmergencyContact(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("param").contactId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/registration/documents/upload-url",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "Get a signed URL (10 min) to upload a document",
      request: jsonBody(DocumentUploadRequest),
      responses: {
        201: jsonContent(DocumentUploadResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await reg.createDocumentUpload(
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
      path: "/v1/me/registration/documents/{documentId}/confirm",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: { params: z.object({ documentId: z.uuid() }) },
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await reg.confirmDocumentUpload(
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
      method: "delete",
      path: "/v1/me/registration/documents/{documentId}",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: { params: z.object({ documentId: z.uuid() }) },
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await reg.removeDocument(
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
      path: "/v1/me/registration/consents",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary:
        "Record consent decisions (versioned; optional consents never block)",
      request: jsonBody(RecordConsentsRequest),
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await reg.recordConsents(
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
      path: "/v1/me/registration/submit",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "Submit for Admin review (member-side requirements must be met)",
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await reg.submitRegistration(deps, ctx(c), getPrincipal(c).userId),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/profile",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      summary: "Own profile (Member ID once verified)",
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await buildRegistrationView(
          deps.db,
          await getProfileByUser(deps.db, getPrincipal(c).userId),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/consents/{consentId}/withdraw",
      tags: ["registration"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: {
        params: z.object({ consentId: z.uuid() }),
        ...jsonBody(ReasonRequest),
      },
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await reg.withdrawConsent(
          deps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("param").consentId,
          c.req.valid("json").reason,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/me/correction-requests",
      tags: ["corrections"],
      security: bearerSecurity,
      middleware: [memberOnly],
      request: jsonBody(CorrectionRequestInput),
      responses: { 201: jsonContent(CorrectionView), ...errorResponses },
    }),
    async (c) => {
      const p = await getProfileByUser(deps.db, getPrincipal(c).userId);
      return c.json(
        await review.requestCorrection(deps, ctx(c), p, c.req.valid("json")),
        201,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/me/correction-requests",
      tags: ["corrections"],
      security: bearerSecurity,
      middleware: [memberOnly],
      responses: {
        200: jsonContent(z.object({ items: z.array(CorrectionView) })),
        ...errorResponses,
      },
    }),
    async (c) => {
      const p = await getProfileByUser(deps.db, getPrincipal(c).userId);
      return c.json(
        { items: await review.listCorrections(deps, { profileId: p.id }) },
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/consent-texts",
      tags: ["consents"],
      security: bearerSecurity,
      summary:
        "Consent texts in force (all versions for HUB_LEAD with ?all=true)",
      request: {
        query: z.object({ all: z.enum(["true", "false"]).optional() }),
      },
      responses: {
        200: jsonContent(z.object({ items: z.array(ConsentTextView) })),
        ...errorResponses,
      },
    }),
    async (c) => {
      const all =
        c.req.valid("query").all === "true" &&
        getPrincipal(c).roles.includes("HUB_LEAD");
      return c.json(
        { items: await admin.listConsentTexts(deps, { all }) },
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/consent-texts",
      tags: ["consents"],
      security: bearerSecurity,
      middleware: [requireRoles("HUB_LEAD")],
      summary: "Publish a new consent text version (forward only)",
      request: jsonBody(CreateConsentTextRequest),
      responses: { 201: jsonContent(ConsentTextView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await admin.publishConsentText(deps, ctx(c), c.req.valid("json")),
        201,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/registrations",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      summary: "Review queue (oldest first, with SLA)",
      request: { query: RegistrationQueueQuery },
      responses: {
        200: jsonContent(RegistrationQueueResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await review.listQueue(deps, getPrincipal(c), c.req.valid("query")),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/registrations/{profileId}",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: { params: ProfileParam },
      responses: { 200: jsonContent(StaffRegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await review.staffRegistrationView(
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
      path: "/v1/registrations/{profileId}/claim",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: { params: ProfileParam },
      responses: { 200: jsonContent(StaffRegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await review.claimReview(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").profileId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/registrations/{profileId}/contact-logs",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: { params: ProfileParam, ...jsonBody(ContactLogRequest) },
      responses: { 200: jsonContent(StaffRegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await review.logContact(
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
      path: "/v1/registrations/{profileId}/identity-check",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: { params: ProfileParam, ...jsonBody(IdentityCheckRequest) },
      responses: { 200: jsonContent(StaffRegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await review.recordAdminCheck(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").profileId,
          "identity",
          c.req.valid("json").notes,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/registrations/{profileId}/teach-back",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: { params: ProfileParam, ...jsonBody(TeachBackRequest) },
      responses: { 200: jsonContent(StaffRegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await review.recordAdminCheck(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").profileId,
          "teach-back",
          c.req.valid("json").notes,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/registrations/{profileId}/request-fixes",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: { params: ProfileParam, ...jsonBody(RequestFixesRequest) },
      responses: { 200: jsonContent(StaffRegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await review.requestFixes(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").profileId,
          c.req.valid("json").notes,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/registrations/{profileId}/approve",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      summary: "Approve → TERVERIFIKASI and issue the Member ID (idempotent)",
      request: { params: ProfileParam },
      responses: { 200: jsonContent(ApproveResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await review.approve(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").profileId,
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/registrations/{profileId}/reject",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: { params: ProfileParam, ...jsonBody(RejectRequest) },
      responses: { 200: jsonContent(StaffRegistrationView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await review.reject(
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
      method: "post",
      path: "/v1/registrations/{profileId}/password-reset-link",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      summary:
        "Staff-assisted password reset for a member of the hub (no OTP in Phase 1)",
      request: { params: ProfileParam },
      responses: { 201: jsonContent(ResetLinkResponse), ...errorResponses },
    }),
    async (c) => {
      const p = await getProfile(deps.db, c.req.valid("param").profileId);
      review.assertStaffAccess(getPrincipal(c), p);
      if (!p.userId || !deps.identity)
        throw new AppError("NOT_FOUND", {
          detail: "Akun member tidak ditemukan",
        });
      const link = await deps.identity.client<{
        token: string;
        expiresAt: string;
      }>(
        `${deps.identity.baseUrl}/internal/users/${p.userId}/password-reset-link`,
        { method: "POST", body: {}, requestId: c.get("requestId") },
      );
      return c.json(link, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/duplicate-candidates",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: {
        query: z.object({
          status: z
            .enum(["PERLU_REVIEW", "BUKAN_DUPLIKAT", "GUNAKAN_PROFIL_LAMA"])
            .default("PERLU_REVIEW"),
        }),
      },
      responses: {
        200: jsonContent(z.object({ items: z.array(DuplicateCandidateView) })),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        {
          items: await review.listDuplicates(
            deps,
            getPrincipal(c),
            c.req.valid("query").status,
          ),
        },
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/duplicate-candidates/{id}/resolve",
      tags: ["review"],
      security: bearerSecurity,
      middleware: [requireRoles("HUB_LEAD")],
      request: {
        params: z.object({ id: z.uuid() }),
        ...jsonBody(ResolveDuplicateRequest),
      },
      responses: {
        200: jsonContent(
          z.object({
            status: z.enum(["BUKAN_DUPLIKAT", "GUNAKAN_PROFIL_LAMA"]),
            profileId: z.uuid(),
          }),
        ),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await review.resolveDuplicate(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").id,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/profiles/search",
      tags: ["profiles"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: {
        query: z.object({
          q: z.string().min(2).optional(),
          birthDate: z.iso.date().optional(),
          phone: z.string().optional(),
          identityNo: z.string().optional(),
        }),
      },
      responses: {
        200: jsonContent(z.object({ items: z.array(ProfileSummary) })),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        { items: await review.searchProfiles(deps, c.req.valid("query")) },
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/profiles/{profileId}",
      tags: ["profiles"],
      security: bearerSecurity,
      middleware: [requireRoles(...ALL_STAFF)],
      summary: "Profile for staff of the hub (identity number masked)",
      request: { params: ProfileParam },
      responses: { 200: jsonContent(RegistrationView), ...errorResponses },
    }),
    async (c) => {
      const p = await getProfile(deps.db, c.req.valid("param").profileId);
      review.assertStaffAccess(getPrincipal(c), p);
      return c.json(await buildRegistrationView(deps.db, p), 200);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/profiles/{profileId}/documents/{documentId}/download-url",
      tags: ["profiles"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: {
        params: z.object({ profileId: z.uuid(), documentId: z.uuid() }),
      },
      responses: {
        200: jsonContent(z.object({ url: z.string(), expiresAt: z.string() })),
        ...errorResponses,
      },
    }),
    async (c) => {
      const { profileId, documentId } = c.req.valid("param");
      return c.json(
        await review.documentDownloadUrl(
          deps,
          ctx(c),
          getPrincipal(c),
          profileId,
          documentId,
        ),
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/correction-requests",
      tags: ["corrections"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: {
        query: z.object({
          status: z
            .enum(["DIAJUKAN", "DISETUJUI", "DITOLAK"])
            .default("DIAJUKAN"),
        }),
      },
      responses: {
        200: jsonContent(z.object({ items: z.array(CorrectionView) })),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        {
          items: await review.listCorrections(deps, {
            actor: getPrincipal(c),
            status: c.req.valid("query").status,
          }),
        },
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/correction-requests/{id}/decide",
      tags: ["corrections"],
      security: bearerSecurity,
      middleware: [reviewers],
      request: {
        params: z.object({ id: z.uuid() }),
        ...jsonBody(DecideCorrectionRequest),
      },
      responses: { 200: jsonContent(CorrectionView), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await review.decideCorrection(
          deps,
          ctx(c),
          getPrincipal(c),
          c.req.valid("param").id,
          c.req.valid("json"),
        ),
        200,
      ),
  );

  app.get("/internal/profiles/:id/summary", internalAuth, async (c) => {
    const p = await getProfile(deps.db, c.req.param("id"));
    return c.json({
      profileId: p.id,
      memberNumber: p.memberNumber,
      fullName: p.fullName,
      hubId: p.hubId,
      registrationStatus: p.status,
    });
  });

  /** Paginated snapshot for Phase 2+ consumers to backfill projections (ids/statuses only). */
  app.get("/internal/snapshots/profiles", internalAuth, async (c) => {
    const cursor = c.req.query("cursor");
    const limit = Math.min(Number(c.req.query("limit") ?? 200), 500);
    const rows = await deps.db
      .select({
        id: profiles.id,
        memberNumber: profiles.memberNumber,
        hubId: profiles.hubId,
        userId: profiles.userId,
        status: profiles.status,
        verifiedAt: profiles.verifiedAt,
      })
      .from(profiles)
      .where(cursor ? gt(profiles.id, cursor) : undefined)
      .orderBy(asc(profiles.id))
      .limit(limit);
    return c.json({
      items: rows,
      nextCursor: rows.length === limit ? rows.at(-1)!.id : null,
    });
  });

  app.post("/internal/jobs/archive-drafts", internalAuth, async (c) =>
    c.json({
      archived: await admin.archiveInactiveDrafts(deps, deps.draftArchiveDays),
    }),
  );

  app.post("/internal/jobs/backfill-hubs", internalAuth, async (c) =>
    c.json({ hubs: await admin.backfillHubs(deps) }),
  );

  return { app, publisher, consumer };
};
