/**
 * Phase 1 end-to-end: Non-Member → Calon Member → Member Terverifikasi, entirely through the gateway,
 * with identity-service and member-service running in-process on real Postgres databases and
 * events delivered between them (P1-G01).
 */
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, inject } from "vitest";
import type { EventEnvelope } from "@repo/contracts";
import { toPushBody, type EventTransport } from "@repo/events";
import {
  createDb,
  createFieldCipher,
  createJwtVerifier,
  createLogger,
  createLookupHasher,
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
  schema,
} from "identity-service/internals";
import { buildApp as buildMember } from "member-service/app";
import { buildGateway } from "../src/app";

const PASSWORD = "Sangat-Rahasia-2026";
const logger = createLogger({ service: "e2e", level: "silent" });

type InProcessApp = {
  request: (input: string, init?: RequestInit) => Response | Promise<Response>;
};

let identityDb: ReturnType<typeof createDb>;
let memberDb: ReturnType<typeof createDb>;
let gateway: ReturnType<typeof buildGateway>;
let flush: () => Promise<void>;
let storage: ReturnType<typeof memoryDriver>;

/** Delivers events to the other service's push endpoint, like a Pub/Sub push subscription. */
const busTo = (target: () => InProcessApp, source: string): EventTransport => ({
  async publish(_topic, envelope: EventEnvelope) {
    const res = await target().request("/internal/events", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-caller": source,
      },
      body: JSON.stringify(toPushBody(envelope)),
    });
    if (!res.ok)
      throw new Error(
        `event delivery failed: ${res.status} ${await res.text()}`,
      );
  },
});

beforeAll(async () => {
  identityDb = createDb(inject("identityDbUrl"), { max: 5 });
  memberDb = createDb(inject("memberDbUrl"), { max: 5 });
  const keys = await loadSigningKeys({ db: identityDb.db, production: false });
  storage = memoryDriver();

  let identityApp: InProcessApp;
  let memberApp: InProcessApp;

  const identity = buildIdentity({
    db: identityDb.db,
    logger,
    keys,
    mfaCipher: createFieldCipher(randomBytes(32).toString("base64")),
    transport: busTo(() => memberApp, "identity-service"),
    issuer: TEST_ISSUER,
    audience: TEST_AUDIENCE,
    accessTtlSec: 900,
    refreshTtlDays: 30,
    internalAuth: { mode: "dev", allowedCallers: [] },
    docs: true,
  });
  identityApp = identity.app;

  const member = buildMember({
    db: memberDb.db,
    logger,
    cipher: createFieldCipher(randomBytes(32).toString("base64")),
    hmac: createLookupHasher(randomBytes(32).toString("base64")),
    storage: storage.driver,
    calendar: { holidays: new Set(), closingHour: 17 },
    reviewSlaDays: 2,
    identity: {
      baseUrl: "http://identity",
      client: async <T>(
        url: string,
        init: { method?: string; body?: unknown } = {},
      ) => {
        const res = await identityApp.request(new URL(url).pathname, {
          method: init.method ?? "GET",
          headers: {
            "content-type": "application/json",
            "x-internal-caller": "member-service",
          },
          body: init.body === undefined ? undefined : JSON.stringify(init.body),
        });
        return (await res.json()) as T;
      },
    },
    transport: busTo(() => identityApp, "member-service"),
    verifier: createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: keys.jwks,
    }),
    internalAuth: { mode: "dev", allowedCallers: [] },
    docs: true,
    draftArchiveDays: 30,
  });
  memberApp = member.app;

  flush = async () => {
    for (let i = 0; i < 5; i++) {
      const n =
        (await identity.publisher.publishPending()) +
        (await member.publisher.publishPending());
      if (n === 0) return;
    }
  };

  const apps: Record<string, InProcessApp> = {
    identity: identityApp,
    member: memberApp,
  };
  gateway = buildGateway({
    logger,
    verifier: createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: keys.jwks,
    }),
    upstreams: { identity: "http://identity", member: "http://member" },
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

  // Seed the platform owner directly (as the seed script does).
  const { secret } = generateTotpSecret("owner@test.local");
  const ownerId = uuidv7();
  await identityDb.db.insert(schema.users).values({
    id: ownerId,
    email: "owner@test.local",
    passwordHash: await hashPassword(PASSWORD),
    status: "AKTIF",
  });
  await identityDb.db
    .insert(schema.roleAssignments)
    .values({ userId: ownerId, role: "SUPER_ADMIN_IT" });
  ownerSecret = secret;
});

afterAll(async () => {
  await identityDb.close();
  await memberDb.close();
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
  it("Non-Member → Calon Member → Member Terverifikasi", async () => {
    const owner = await staffSignIn("owner@test.local");
    const hub = await call(
      "POST",
      "/v1/hubs",
      { code: "JKT01", name: "Hub Jakarta Selatan", timezone: "Asia/Jakarta" },
      { token: owner.token, idem: randomUUID() },
    );
    expect(hub.status).toBe(201);
    await flush(); // hub.created.v1 → member-service hub_ref

    const invite = await call(
      "POST",
      "/v1/users/invitations",
      {
        email: "admin.jkt01@test.local",
        role: "ADMIN_CRM",
        hubId: hub.body.id,
      },
      { token: owner.token },
    );
    expect(invite.status).toBe(201);
    expect(
      (
        await call("POST", "/v1/auth/accept-invitation", {
          token: invite.body.token,
          password: PASSWORD,
        })
      ).status,
    ).toBe(200);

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
    let memberToken = signUp.body.accessToken as string;

    const created = await call("POST", "/v1/me/registration", undefined, {
      token: memberToken,
    });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe("BELUM_LENGKAP");
    expect(created.body.sections.contact.phone).toBe("+6281234567000"); // prefilled from identity
    await flush(); // registration.created.v1 → identity links the profile

    const put = (section: string, body: unknown) =>
      call("PUT", `/v1/me/registration/sections/${section}`, body, {
        token: memberToken,
      });
    expect((await put("hub", { hubId: hub.body.id })).status).toBe(200);
    expect(
      (
        await put("identity", {
          fullName: "Siti Rahmawati",
          birthDate: "1980-05-17",
          sex: "PEREMPUAN",
          identityType: "KTP",
          identityNumber: "3171234567890001",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await put("address", {
          address: "Jl. Kenanga No. 10",
          city: "Jakarta Selatan",
          province: "DKI Jakarta",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await put("preferences", {
          preferredChannel: "WHATSAPP",
          language: "id",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await put("interest", {
          referralSource: "KOMUNITAS",
          interestedPackage: "Program Sehat Metabolisme 12 Minggu",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await call(
          "POST",
          "/v1/me/registration/emergency-contacts",
          {
            name: "Budi Santoso",
            relationship: "Suami",
            phone: "081300001111",
          },
          { token: memberToken },
        )
      ).status,
    ).toBe(201);
    const upload = await call(
      "POST",
      "/v1/me/registration/documents/upload-url",
      {
        type: "IDENTITAS",
        fileName: "ktp.jpg",
        contentType: "image/jpeg",
        sizeBytes: 150_000,
      },
      { token: memberToken },
    );
    storage.put(upload.body.uploadUrl.replace("memory://upload/", ""), {
      sizeBytes: 150_000,
      contentType: "image/jpeg",
    });
    expect(
      (
        await call(
          "POST",
          `/v1/me/registration/documents/${upload.body.documentId}/confirm`,
          undefined,
          { token: memberToken },
        )
      ).status,
    ).toBe(200);
    const texts = await call("GET", "/v1/consent-texts", undefined, {
      token: memberToken,
    });
    const consent = await call(
      "POST",
      "/v1/me/registration/consents",
      {
        decisions: texts.body.items.map((t: { id: string; type: string }) => ({
          consentTextId: t.id,
          decision: t.type === "FOTO" ? "TIDAK_SETUJU" : "SETUJU",
        })),
      },
      { token: memberToken },
    );
    expect(consent.body.gaps).toEqual([]);

    const submitKey = randomUUID();
    const submitted = await call(
      "POST",
      "/v1/me/registration/submit",
      undefined,
      { token: memberToken, idem: submitKey },
    );
    expect(submitted.status).toBe(200);
    expect(submitted.body.status).toBe("MENUNGGU_REVIEW");
    const retried = await call(
      "POST",
      "/v1/me/registration/submit",
      undefined,
      { token: memberToken, idem: submitKey },
    );
    expect(retried.headers.get("idempotent-replayed")).toBe("true");

    const queue = await call("GET", "/v1/registrations", undefined, {
      token: admin.token,
    });
    const item = queue.body.items[0];
    expect(item.fullName).toBe("Siti Rahmawati");
    const pid = item.profileId as string;
    expect(
      (
        await call("POST", `/v1/registrations/${pid}/claim`, undefined, {
          token: admin.token,
        })
      ).status,
    ).toBe(200);
    await call(
      "POST",
      `/v1/registrations/${pid}/contact-logs`,
      { channel: "WHATSAPP", outcome: "Dikonfirmasi", contactVerified: true },
      { token: admin.token },
    );
    await call(
      "POST",
      `/v1/registrations/${pid}/identity-check`,
      { checked: true },
      { token: admin.token },
    );
    await call(
      "POST",
      `/v1/registrations/${pid}/teach-back`,
      { understood: true },
      { token: admin.token },
    );
    const approved = await call(
      "POST",
      `/v1/registrations/${pid}/approve`,
      undefined,
      { token: admin.token, idem: randomUUID() },
    );
    expect(approved.status).toBe(200);
    expect(approved.body.memberNumber).toMatch(/^LH-JKT01-\d{4}-00001$/);
    await flush();

    const refreshed = await call("POST", "/v1/auth/refresh", {
      refreshToken: signUp.body.refreshToken,
    });
    expect(refreshed.body.user.memberId).toBe(pid);
    memberToken = refreshed.body.accessToken;
    const me = await call("GET", "/v1/me", undefined, { token: memberToken });
    expect(me.status).toBe(200);
    expect(me.body.user.data.roles).toEqual(["MEMBER"]);
    expect(me.body.registration.data.status).toBe("TERVERIFIKASI");
    expect(me.body.registration.data.memberNumber).toBe(
      approved.body.memberNumber,
    );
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

  it("serves combined OpenAPI docs in non-production", async () => {
    const doc = await call("GET", "/v1/openapi.json");
    expect(Object.keys(doc.body.paths)).toEqual(
      expect.arrayContaining([
        "/v1/auth/sign-up",
        "/v1/me/registration/submit",
      ]),
    );
  });

  it("rate-limits sign-up per client IP", async () => {
    const limited = buildGateway({
      logger,
      verifier: async () => {
        throw new Error("unused");
      },
      upstreams: { identity: "http://identity", member: "http://member" },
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
