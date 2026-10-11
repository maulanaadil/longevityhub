import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { outbox, auditLog } from "@repo/service-kit";
import { createJwtVerifier } from "@repo/service-kit";
import { TEST_AUDIENCE, TEST_ISSUER } from "@repo/service-kit/testing";
import { currentTotp } from "../src/domain/totp";
import { users } from "../src/db/schema";
import { toPushBody } from "@repo/events";
import type { JSONWebKeySet } from "jose";
import { PASSWORD, setupIdentity } from "./helpers";

let t: Awaited<ReturnType<typeof setupIdentity>>;

beforeAll(async () => {
  t = await setupIdentity();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.reset();
});

const signUp = (
  phone = "081234567890",
  extra: Record<string, unknown> = {},
  idempotencyKey?: string,
) =>
  t.call(
    "POST",
    "/v1/auth/sign-up",
    { phone, password: PASSWORD, ...extra },
    { idempotencyKey },
  );

describe("member sign-up (P1-B05, P1-T01, P1-T02)", () => {
  it("creates an AKTIF account with only the MEMBER role and signs the member in", async () => {
    const res = await signUp();
    expect(res.status).toBe(201);
    expect(res.body.user.roles).toEqual(["MEMBER"]);
    expect(res.body.user.phone).toBe("+6281234567890");
    expect(res.body.user.email).toBeNull();
    expect(res.body.mfaPending).toBe(false);

    const verify = createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: async () =>
        (await (
          await t.app.request("/.well-known/jwks.json")
        ).json()) as JSONWebKeySet,
    });
    const principal = await verify(res.body.accessToken);
    expect(principal.roles).toEqual(["MEMBER"]);
    expect(principal.mfa).toBe(false);

    const types = (await t.db.select().from(outbox)).map((r) => r.type);
    expect(types).toContain("user.registered.v1");
  });

  it("rejects a phone that is already registered, in any format", async () => {
    expect((await signUp("081234567890")).status).toBe(201);
    const dup = await signUp("+62 812-3456-7890");
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe("PHONE_ALREADY_REGISTERED");
    expect(dup.headers.get("content-type")).toContain(
      "application/problem+json",
    );
  });

  it("rejects invalid phones and weak passwords with Indonesian messages", async () => {
    expect((await signUp("123")).status).toBe(400);
    const weak = await t.call("POST", "/v1/auth/sign-up", {
      phone: "081298765432",
      password: "1234567890",
    });
    expect(weak.status).toBe(422);
    expect(weak.body.code).toBe("WEAK_PASSWORD");
    expect(weak.body.title).toBe("Kata sandi terlalu lemah");
  });

  it("ignores attempts to self-assign staff roles", async () => {
    const res = await signUp("081211112222", { roles: ["SUPER_ADMIN_IT"] });
    expect(res.status).toBe(201);
    expect(res.body.user.roles).toEqual(["MEMBER"]);
  });

  it("replays the original response for a retried Idempotency-Key (P1-T18)", async () => {
    const first = await signUp("081233334444", {}, "key-1");
    const retry = await signUp("081233334444", {}, "key-1");
    expect(retry.status).toBe(201);
    expect(retry.headers.get("idempotent-replayed")).toBe("true");
    expect(retry.body.user.id).toBe(first.body.user.id);
    const count = await t.db.select().from(users);
    expect(count).toHaveLength(1);
  });
});

describe("sign-in, lockout and refresh (P1-B07)", () => {
  it("signs in with phone or email and locks after 5 failures", async () => {
    await signUp("081255556666", { email: "Budi@Example.com" });
    expect(
      (
        await t.call("POST", "/v1/auth/sign-in", {
          identifier: "081255556666",
          password: PASSWORD,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await t.call("POST", "/v1/auth/sign-in", {
          identifier: "budi@example.com",
          password: PASSWORD,
        })
      ).status,
    ).toBe(200);

    for (let i = 0; i < 5; i++) {
      const bad = await t.call("POST", "/v1/auth/sign-in", {
        identifier: "081255556666",
        password: "salah-salah-salah",
      });
      expect(bad.body.code).toBe("INVALID_CREDENTIALS");
    }
    const locked = await t.call("POST", "/v1/auth/sign-in", {
      identifier: "081255556666",
      password: PASSWORD,
    });
    expect(locked.status).toBe(423);
    expect(locked.body.code).toBe("ACCOUNT_LOCKED");
    const audits = await t.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "auth.locked"));
    expect(audits).toHaveLength(1);
  });

  it("rotates refresh tokens and revokes the family when an old token is reused", async () => {
    const { body } = await signUp("081277778888");
    const first = await t.call("POST", "/v1/auth/refresh", {
      refreshToken: body.refreshToken,
    });
    expect(first.status).toBe(200);
    const reuse = await t.call("POST", "/v1/auth/refresh", {
      refreshToken: body.refreshToken,
    });
    expect(reuse.body.code).toBe("INVALID_REFRESH_TOKEN");
    // the whole family is revoked, including the newest token
    const after = await t.call("POST", "/v1/auth/refresh", {
      refreshToken: first.body.refreshToken,
    });
    expect(after.body.code).toBe("INVALID_REFRESH_TOKEN");
  });
});

describe("staff onboarding & MFA (P1-B06, P1-T19)", () => {
  it("invites a HUB_LEAD who must enroll TOTP before using staff APIs", async () => {
    const hub = await t.createHubRow();
    const admin = await t.staffSession("SUPER_ADMIN_IT", null);
    const inv = await t.call(
      "POST",
      "/v1/users/invitations",
      { email: "lead@test.local", role: "HUB_LEAD", hubId: hub.id },
      { token: admin.tokens.accessToken },
    );
    expect(inv.status).toBe(201);

    expect(
      (
        await t.call("POST", "/v1/auth/accept-invitation", {
          token: inv.body.token,
          password: PASSWORD,
        })
      ).status,
    ).toBe(200);
    // single use
    expect(
      (
        await t.call("POST", "/v1/auth/accept-invitation", {
          token: inv.body.token,
          password: PASSWORD,
        })
      ).body.code,
    ).toBe("INVITATION_INVALID");

    const pending = await t.call("POST", "/v1/auth/sign-in", {
      identifier: "lead@test.local",
      password: PASSWORD,
    });
    expect(pending.status).toBe(200);
    expect(pending.body.mfaPending).toBe(true);

    const blocked = await t.call("GET", "/v1/users", undefined, {
      token: pending.body.accessToken,
    });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("MFA_ENROLLMENT_REQUIRED");

    const enroll = await t.call("POST", "/v1/auth/mfa/enroll", undefined, {
      token: pending.body.accessToken,
    });
    expect(enroll.status).toBe(200);
    const verified = await t.call(
      "POST",
      "/v1/auth/mfa/verify",
      { code: currentTotp(enroll.body.secret) },
      { token: pending.body.accessToken },
    );
    expect(verified.status).toBe(200);
    expect(verified.body.mfaPending).toBe(false);

    const list = await t.call("GET", "/v1/users", undefined, {
      token: verified.body.accessToken,
    });
    expect(list.status).toBe(200);

    // next sign-in requires the TOTP code
    const noCode = await t.call("POST", "/v1/auth/sign-in", {
      identifier: "lead@test.local",
      password: PASSWORD,
    });
    expect(noCode.body.code).toBe("MFA_REQUIRED");
  });

  it("does not let a HUB_LEAD grant DOKTER or act outside their hub", async () => {
    const hubA = await t.createHubRow("JKT01");
    const hubB = await t.createHubRow("DPS01");
    const lead = await t.staffSession("HUB_LEAD", hubA.id);
    const dokter = await t.call(
      "POST",
      "/v1/users/invitations",
      { email: "dr@test.local", role: "DOKTER", hubId: hubA.id },
      { token: lead.tokens.accessToken },
    );
    expect(dokter.body.code).toBe("ROLE_GRANT_FORBIDDEN");
    const otherHub = await t.call(
      "POST",
      "/v1/users/invitations",
      { email: "admin@test.local", role: "ADMIN_CRM", hubId: hubB.id },
      { token: lead.tokens.accessToken },
    );
    expect(otherHub.body.code).toBe("ROLE_GRANT_FORBIDDEN");
    const ok = await t.call(
      "POST",
      "/v1/users/invitations",
      { email: "admin@test.local", role: "ADMIN_CRM", hubId: hubA.id },
      { token: lead.tokens.accessToken },
    );
    expect(ok.status).toBe(201);
  });

  it("invalidates existing refresh tokens when roles change", async () => {
    const hub = await t.createHubRow();
    const admin = await t.staffSession("SUPER_ADMIN_IT", null);
    const coach = await t.staffSession("HEALTH_COACH", hub.id);
    const grant = await t.call(
      "POST",
      `/v1/users/${coach.id}/roles`,
      { role: "ADMIN_CRM", hubId: hub.id },
      { token: admin.tokens.accessToken },
    );
    expect(grant.status).toBe(201);
    const refresh = await t.call("POST", "/v1/auth/refresh", {
      refreshToken: coach.tokens.refreshToken,
    });
    expect(refresh.body.code).toBe("INVALID_REFRESH_TOKEN");
  });
});

describe("hubs & audit", () => {
  it("lets SUPER_ADMIN_IT create hubs (event emitted) and lists active hubs publicly", async () => {
    const admin = await t.staffSession("SUPER_ADMIN_IT", null);
    const res = await t.call(
      "POST",
      "/v1/hubs",
      { code: "jkt02", name: "Hub Jakarta Barat", timezone: "Asia/Jakarta" },
      { token: admin.tokens.accessToken },
    );
    expect(res.status).toBe(201);
    expect(res.body.code).toBe("JKT02");
    expect(res.headers.get("etag")).toBe('"1"');

    const pub = await t.call("GET", "/v1/hubs");
    expect(pub.body.items.map((h: { code: string }) => h.code)).toEqual([
      "JKT02",
    ]);

    await t.publisher.publishPending();
    expect(t.events.published.map((e) => e.envelope.type)).toContain(
      "hub.created.v1",
    );

    const stale = await t.call(
      "PATCH",
      `/v1/hubs/${res.body.id}`,
      { name: "Hub Jakarta Barat Baru" },
      { token: admin.tokens.accessToken, ifMatch: 9 },
    );
    expect(stale.status).toBe(412);
  });

  it("rejects hub creation by non super admins", async () => {
    const hub = await t.createHubRow();
    const lead = await t.staffSession("HUB_LEAD", hub.id);
    const res = await t.call(
      "POST",
      "/v1/hubs",
      { code: "BDG01", name: "Hub Bandung" },
      { token: lead.tokens.accessToken },
    );
    expect(res.status).toBe(403);
  });

  it("keeps log_audit append-only", async () => {
    await signUp("081299990000");
    await expect(
      t.db.execute(sql`update log_audit set aksi = 'x'`),
    ).rejects.toThrow();
    await expect(t.db.execute(sql`delete from log_audit`)).rejects.toThrow();
  });
});

describe("member-service events", () => {
  const envelope = (type: string, data: unknown) => ({
    id: crypto.randomUUID(),
    type,
    source: "member-service",
    occurredAt: new Date().toISOString(),
    aggregateId: crypto.randomUUID(),
    aggregateVersion: 1,
    hubId: null,
    actor: { userId: null, role: "system" },
    data,
  });
  const push = (env: unknown) =>
    t.call("POST", "/internal/events", toPushBody(env as never), {
      headers: { "x-internal-caller": "member-service" },
    });

  it("links the profile on registration.created and puts memberId in refreshed tokens", async () => {
    const { body } = await t.call("POST", "/v1/auth/sign-up", {
      phone: "081200001111",
      password: PASSWORD,
    });
    const profileId = crypto.randomUUID();
    expect(
      (
        await push(
          envelope("registration.created.v1", {
            profileId,
            userId: body.user.id,
          }),
        )
      ).body.result,
    ).toBe("processed");
    const refreshed = await t.call("POST", "/v1/auth/refresh", {
      refreshToken: body.refreshToken,
    });
    expect(refreshed.body.user.memberId).toBe(profileId);
  });

  it("deactivates the account when the registration is rejected", async () => {
    const { body } = await t.call("POST", "/v1/auth/sign-up", {
      phone: "081200002222",
      password: PASSWORD,
    });
    await push(
      envelope("registration.rejected.v1", {
        profileId: crypto.randomUUID(),
        userId: body.user.id,
        round: 1,
        reasonCode: "DITOLAK_REVIEW",
      }),
    );
    const signIn = await t.call("POST", "/v1/auth/sign-in", {
      identifier: "081200002222",
      password: PASSWORD,
    });
    expect(signIn.body.code).toBe("ACCOUNT_DISABLED");
    const refresh = await t.call("POST", "/v1/auth/refresh", {
      refreshToken: body.refreshToken,
    });
    expect(refresh.body.code).toBe("INVALID_REFRESH_TOKEN");
  });
});
