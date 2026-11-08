/**
 * Phase 1 end-to-end: Non-Member → Calon Member → Member Terverifikasi → skrining awal, entirely through the gateway,
 * with identity-, member- and notification-service running in-process on real Postgres databases (P1-G01).
 */
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, inject } from "vitest";
import { AGREEMENT_DOCUMENTS, AgreementType } from "@repo/contracts";
import { toPushBody, type EventTransport } from "@repo/events";
import {
  createDb,
  createFieldCipher,
  createJwtVerifier,
  createLogger,
  uuidv7,
} from "@repo/service-kit";
import { TEST_AUDIENCE, TEST_ISSUER } from "@repo/service-kit/testing";
import { memoryDriver } from "@repo/storage";
import { buildApp as buildIdentity } from "identity-service/app";
import {
  currentTotp,
  generateTotpSecret,
  hashPassword,
  loadSigningKeys,
  roleAssignments,
  users,
} from "identity-service/internals";
import { buildApp as buildMember } from "member-service/app";
import { buildApp as buildNotification } from "notification-service/app";
import { buildGateway } from "../src/app";

const PASSWORD = "Sangat-Rahasia-2026";
const logger = createLogger({ service: "e2e", level: "silent" });

type InProcessApp = {
  request: (input: string, init?: RequestInit) => Response | Promise<Response>;
};

let identityDb: ReturnType<typeof createDb>;
let memberDb: ReturnType<typeof createDb>;
let notificationDb: ReturnType<typeof createDb>;
let publishMemberEvents: () => Promise<number>;
let gateway: ReturnType<typeof buildGateway>;
const storage = memoryDriver();

beforeAll(async () => {
  identityDb = createDb(inject("identityDbUrl"), { max: 5 });
  memberDb = createDb(inject("memberDbUrl"), { max: 5 });
  notificationDb = createDb(inject("notificationDbUrl"), { max: 5 });
  const keys = await loadSigningKeys({ db: identityDb.db, production: false });

  let identityApp: InProcessApp;

  const identity = buildIdentity({
    db: identityDb.db,
    logger,
    keys,
    mfaCipher: createFieldCipher(randomBytes(32).toString("base64")),
    transport: { publish: async () => {} },
    issuer: TEST_ISSUER,
    audience: TEST_AUDIENCE,
    accessTtlSec: 900,
    refreshTtlDays: 30,
    internalAuth: { mode: "dev", allowedCallers: [] },
    docs: true,
  });
  identityApp = identity.app;

  const notification = buildNotification({
    db: notificationDb.db,
    logger,
    push: { send: async () => ({ invalidTokens: [] }) },
    verifier: createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: keys.jwks,
    }),
    internalAuth: { mode: "dev", allowedCallers: [] },
    docs: true,
  });
  const toNotification: EventTransport = {
    async publish(_topic, envelope) {
      const res = await notification.request("/internal/events", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-caller": envelope.source,
        },
        body: JSON.stringify(toPushBody(envelope)),
      });
      if (!res.ok) throw new Error(`notification-service ${res.status}`);
    },
  };

  const member = buildMember({
    db: memberDb.db,
    logger,
    calendar: { holidays: new Set(), closingHour: 17 },
    screeningSlaDays: 2,
    paymentVerificationSlaDays: 1,
    baselineSlaDays: 3,
    paymentInstructions: {
      bankName: "Bank Uji",
      accountNumber: "1234567890",
      accountHolder: "Longevity Hub",
      note: "",
    },
    storage: storage.driver,
    midtrans: null,
    transport: toNotification,
    internalAuth: { mode: "dev", allowedCallers: [] },
    identity: {
      baseUrl: "http://identity",
      client: async <T>(
        url: string,
        init: { method?: string; body?: unknown } = {},
      ) => {
        const target = new URL(url);
        const res = await identityApp.request(
          `${target.pathname}${target.search}`,
          {
            method: init.method ?? "GET",
            headers: {
              "content-type": "application/json",
              "x-internal-caller": "member-service",
            },
            body:
              init.body === undefined ? undefined : JSON.stringify(init.body),
          },
        );
        return (await res.json()) as T;
      },
    },
    verifier: createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: keys.jwks,
    }),
    docs: true,
  });

  publishMemberEvents = member.publisher.publishPending;
  const apps: Record<string, InProcessApp> = {
    identity: identityApp,
    member: member.app,
    notification,
  };
  gateway = buildGateway({
    logger,
    verifier: createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: keys.jwks,
    }),
    upstreams: {
      identity: "http://identity",
      member: "http://member",
      notification: "http://notification",
    },
    fetch: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      return apps[url.host]!.request(`${url.pathname}${url.search}`, init);
    }) as typeof fetch,
    docs: true,
    limits: {
      signUpPerHour: 100,
      signInPerMinute: 100,
      defaultPerMinute: 1000,
    },
  });

  const { secret } = generateTotpSecret("owner@test.local");
  const ownerId = uuidv7();
  await identityDb.db.insert(users).values({
    id: ownerId,
    email: "owner@test.local",
    passwordHash: await hashPassword(PASSWORD),
    status: "AKTIF",
  });
  await identityDb.db
    .insert(roleAssignments)
    .values({ userId: ownerId, role: "SUPER_ADMIN_IT" });
  ownerSecret = secret;
});

afterAll(async () => {
  await identityDb.close();
  await memberDb.close();
  await notificationDb.close();
});

let ownerSecret = "";

const call = async (
  method: string,
  path: string,
  body?: unknown,
  opts: {
    token?: string;
    idem?: string;
    headers?: Record<string, string>;
  } = {},
) => {
  const res = await gateway.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.idem ? { "idempotency-key": opts.idem } : {}),
      ...opts.headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return {
    status: res.status,
    headers: res.headers,
    body: text ? JSON.parse(text) : undefined,
  };
};

/** Signs a staff user in through the gateway, enrolling TOTP on first use. */
const staffSignIn = async (identifier: string, secret?: string) => {
  const first = await call("POST", "/v1/auth/sign-in", {
    identifier,
    password: PASSWORD,
    ...(secret ? { totpCode: currentTotp(secret) } : {}),
  });
  expect(first.status).toBe(200);
  if (!first.body.mfaPending)
    return { token: first.body.accessToken as string, secret: secret! };
  const enroll = await call("POST", "/v1/auth/mfa/enroll", undefined, {
    token: first.body.accessToken,
  });
  const verified = await call(
    "POST",
    "/v1/auth/mfa/verify",
    { code: currentTotp(enroll.body.secret) },
    { token: first.body.accessToken },
  );
  expect(verified.status).toBe(200);
  return {
    token: verified.body.accessToken as string,
    secret: enroll.body.secret as string,
  };
};

describe("Phase 1 golden path through the gateway", () => {
  it("Non-Member → Calon Member → Member Terverifikasi → skrining awal", async () => {
    const owner = await staffSignIn("owner@test.local");
    const hub = await call(
      "POST",
      "/v1/hubs",
      { code: "JKT01", name: "Hub Jakarta Selatan", timezone: "Asia/Jakarta" },
      { token: owner.token, idem: randomUUID() },
    );
    expect(hub.status).toBe(201);

    const invite = async (email: string, role: string) => {
      const res = await call(
        "POST",
        "/v1/users/invitations",
        { email, role, hubId: hub.body.id },
        { token: owner.token },
      );
      expect(res.status).toBe(201);
      const accepted = await call("POST", "/v1/auth/accept-invitation", {
        token: res.body.token,
        password: PASSWORD,
      });
      expect(accepted.status).toBe(200);
    };
    await invite("admin.jkt01@test.local", "ADMIN_CRM");
    await invite("dokter.jkt01@test.local", "DOKTER");

    // MFA-pending staff are stopped at the gateway
    const pending = await call("POST", "/v1/auth/sign-in", {
      identifier: "admin.jkt01@test.local",
      password: PASSWORD,
    });
    expect(pending.body.mfaPending).toBe(true);
    const blocked = await call("GET", "/v1/registrations", undefined, {
      token: pending.body.accessToken,
    });
    expect(blocked.body.code).toBe("MFA_ENROLLMENT_REQUIRED");
    const admin = await staffSignIn("admin.jkt01@test.local");

    const hubs = await call("GET", "/v1/hubs");
    expect(hubs.body.items.map((h: { code: string }) => h.code)).toContain(
      "JKT01",
    );
    const signUp = await call(
      "POST",
      "/v1/auth/sign-up",
      { phone: "0812-3456-7000", password: PASSWORD },
      { idem: randomUUID() },
    );
    expect(signUp.status).toBe(201);
    const memberToken = signUp.body.accessToken as string;

    const onboarding = {
      fullName: "Siti Rahmawati",
      birthDate: "1975-04-12",
      sex: "PEREMPUAN",
      hubId: hub.body.id,
    };
    const created = await call("POST", "/v1/me/registration", onboarding, {
      token: memberToken,
    });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe("MENUNGGU_VERIFIKASI");
    expect(created.body.phone).toBe("+6281234567000"); // taken from the identity account
    const again = await call("POST", "/v1/me/registration", onboarding, {
      token: memberToken,
    });
    expect(again.body.code).toBe("REGISTRATION_ALREADY_EXISTS");

    const review = {
      motivationNote: "Ingin menjaga kebugaran bersama komunitas Hub.",
      nik: "3174055204750001",
      identityMatches: true,
    };
    const queue = await call("GET", "/v1/registrations", undefined, {
      token: admin.token,
    });
    const item = queue.body.items[0];
    expect(item.fullName).toBe("Siti Rahmawati");
    const pid = item.profileId as string;
    const unreviewed = await call(
      "POST",
      `/v1/registrations/${pid}/verify`,
      review,
      { token: admin.token, idem: randomUUID() },
    );
    expect(unreviewed.body.code).toBe("DOCUMENTS_REQUIRED");

    for (const file of [
      {
        type: "KTP",
        fileName: "ktp.jpg",
        contentType: "image/jpeg",
        sizeBytes: 120_000,
      },
      {
        type: "VIDEO_MOTIVASI",
        fileName: "motivasi.mp4",
        contentType: "video/mp4",
        sizeBytes: 8_000_000,
      },
    ]) {
      const target = await call(
        "POST",
        "/v1/me/registration/documents/upload-url",
        file,
        { token: memberToken },
      );
      expect(target.status).toBe(201);
      storage.put(target.body.uploadUrl.replace("memory://upload/", ""), {
        sizeBytes: file.sizeBytes,
        contentType: file.contentType,
      });
      const confirmed = await call(
        "POST",
        `/v1/me/registration/documents/${target.body.documentId}/confirm`,
        undefined,
        { token: memberToken },
      );
      expect(confirmed.status).toBe(200);
    }

    const verified = await call(
      "POST",
      `/v1/registrations/${pid}/verify`,
      review,
      { token: admin.token, idem: randomUUID() },
    );
    expect(verified.status).toBe(200);
    expect(verified.body.memberNumber).toMatch(/^LH-JKT01-\d{4}-00001$/);
    expect(verified.body.screening.status).toBe("MENUNGGU_SKRINING");

    const healthInfo = await call(
      "PUT",
      "/v1/me/screening/health-info",
      {
        complaintsGoals: "Ingin lebih bugar",
        medicalHistory: "Tidak ada",
        medicationsAllergies: "Tidak ada",
        activityLimitations: "Tidak ada",
        redFlags: [],
      },
      { token: memberToken },
    );
    expect(healthInfo.status).toBe(200);

    const doctor = await staffSignIn("dokter.jkt01@test.local");
    const screenings = await call("GET", "/v1/screenings", undefined, {
      token: doctor.token,
    });
    expect(screenings.body.items[0].profileId).toBe(pid);
    const decided = await call(
      "POST",
      `/v1/screenings/${screenings.body.items[0].screeningId}/decision`,
      {
        anamnesis: {
          complaintsGoals: "Ingin lebih bugar",
          relevantHistory: "",
          medicationsAllergies: "",
        },
        examination: "TD 120/80 mmHg, BMI 23",
        clinicalAssessment: "Tidak ada hambatan mengikuti program",
        healthStatus: "HIJAU",
        directive: "LANJUT_ASESMEN",
      },
      { token: doctor.token, idem: randomUUID() },
    );
    expect(decided.status).toBe(200);
    expect(decided.body.eligibility).toBe("LAYAK");

    const agreed = await call(
      "POST",
      "/v1/me/agreements",
      {
        decisions: AgreementType.options.map((type) => ({
          type,
          version: AGREEMENT_DOCUMENTS[type].version,
          accepted: true,
          items: AGREEMENT_DOCUMENTS[type].items.map((i) => i.code),
        })),
      },
      { token: memberToken },
    );
    expect(agreed.status).toBe(201);

    await publishMemberEvents();
    const doctorInbox = await call("GET", "/v1/me/notifications", undefined, {
      token: doctor.token,
    });
    expect(doctorInbox.status).toBe(200);
    expect(doctorInbox.body).toMatchObject({
      unreadCount: 1,
      items: [{ type: "ORDER_PROGRAM", title: "Order program baru" }],
    });
    const device = await call(
      "PUT",
      "/v1/me/devices",
      { token: "ExponentPushToken[e2e]", platform: "android" },
      { token: doctor.token },
    );
    expect(device.status).toBe(204);

    const me = await call("GET", "/v1/me", undefined, { token: memberToken });
    expect(me.status).toBe(200);
    expect(me.body.user.data.roles).toEqual(["MEMBER"]);
    expect(me.body.registration.data).toMatchObject({
      status: "TERVERIFIKASI",
      memberNumber: verified.body.memberNumber,
      screening: {
        status: "SELESAI",
        healthStatus: "HIJAU",
        eligibility: "LAYAK",
      },
      agreementsComplete: true,
    });
  });

  it("never exposes internal endpoints and rejects unauthenticated access", async () => {
    expect(
      (
        await call(
          "POST",
          "/internal/events",
          {},
          { headers: { "x-internal-caller": "x" } },
        )
      ).status,
    ).toBe(404);
    expect((await call("GET", "/v1/registrations")).body.code).toBe(
      "UNAUTHENTICATED",
    );
    expect((await call("GET", "/v1/unknown", undefined, {})).status).toBe(401);
  });

  it("lets a Midtrans notification through without a token, to be judged by its signature", async () => {
    const res = await call("POST", "/v1/payments/midtrans/notification", {
      order_id: "INV-JKT01-2611-00001-1",
      status_code: "200",
      gross_amount: "750000.00",
      signature_key: "0".repeat(128),
      transaction_status: "settlement",
    });
    expect(res.body.code).toBe("PAYMENT_GATEWAY_UNAVAILABLE");
  });

  it("serves combined OpenAPI docs in non-production", async () => {
    const doc = await call("GET", "/v1/openapi.json");
    expect(Object.keys(doc.body.paths)).toEqual(
      expect.arrayContaining([
        "/v1/auth/sign-up",
        "/v1/me/registration",
        "/v1/screenings/{screeningId}/decision",
        "/v1/me/notifications",
      ]),
    );
  });

  it("rate-limits sign-up per client IP", async () => {
    const limited = buildGateway({
      logger,
      verifier: async () => {
        throw new Error("unused");
      },
      upstreams: {
        identity: "http://identity",
        member: "http://member",
        notification: "http://notification",
      },
      fetch: (async () => new Response(null, { status: 204 })) as typeof fetch,
      docs: false,
      limits: {
        signUpPerHour: 2,
        signInPerMinute: 100,
        defaultPerMinute: 1000,
      },
    });
    const hit = () =>
      limited.request("/v1/auth/sign-up", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.1" },
        body: "{}",
      });
    expect((await hit()).status).toBe(204);
    expect((await hit()).status).toBe(204);
    const third = await hit();
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).not.toBeNull();
  });
});
