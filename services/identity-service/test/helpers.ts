import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { inject } from "vitest";
import { memoryTransport } from "@repo/events";
import {
  createDb,
  createFieldCipher,
  createLogger,
  uuidv7,
} from "@repo/service-kit";
import {
  jsonRequest,
  TEST_AUDIENCE,
  TEST_ISSUER,
} from "@repo/service-kit/testing";
import type { Role, TokenResponse } from "@repo/contracts";
import { buildApp } from "../src/app";
import { loadSigningKeys } from "../src/domain/keys";
import { hashPassword } from "../src/domain/password";
import { currentTotp, generateTotpSecret } from "../src/domain/totp";
import { hubs } from "../src/modules/hubs/schema";
import { roleAssignments, users } from "../src/modules/users/schema";

export const PASSWORD = "Sangat-Rahasia-2026";

export const setupIdentity = async () => {
  const { db, close } = createDb(inject("databaseUrl"), { max: 3 });
  const keys = await loadSigningKeys({ db, production: false });
  const mfaCipher = createFieldCipher(randomBytes(32).toString("base64"));
  const events = memoryTransport();
  const { app, publisher } = buildApp({
    db,
    logger: createLogger({ service: "identity-test", level: "silent" }),
    keys,
    mfaCipher,
    transport: events.transport,
    issuer: TEST_ISSUER,
    audience: TEST_AUDIENCE,
    accessTtlSec: 900,
    refreshTtlDays: 30,
    internalAuth: { mode: "dev", allowedCallers: [] },
    docs: false,
  });

  const reset = async () => {
    await db.execute(sql`truncate table sessions, reset_kata_sandi, undangan, penugasan_peran, pengguna, hub,
      outbox, processed_events, idempotency_keys, log_audit restart identity cascade`);
    events.published.length = 0;
  };

  const call = async (
    method: string,
    path: string,
    body?: unknown,
    opts: Parameters<typeof jsonRequest>[2] = {},
  ) => {
    const res = await app.request(path, jsonRequest(method, body, opts));
    const text = await res.text();
    return {
      status: res.status,
      headers: res.headers,
      body: text ? JSON.parse(text) : undefined,
    };
  };

  const createHubRow = async (code = "JKT01") => {
    const [h] = await db
      .insert(hubs)
      .values({ code, name: `Hub ${code}`, timezone: "Asia/Jakarta" })
      .returning();
    return h!;
  };

  /** Inserts an active staff user with TOTP enabled and signs in. */
  const staffSession = async (
    role: Role,
    hubId: string | null,
    email = `${role.toLowerCase()}-${uuidv7()}@test.local`,
  ) => {
    const { secret } = generateTotpSecret(email);
    const id = uuidv7();
    await db.insert(users).values({
      id,
      email,
      passwordHash: await hashPassword(PASSWORD),
      status: "AKTIF",
      mfaEnabled: true,
      totpSecretEnc: mfaCipher.encrypt(secret),
    });
    await db.insert(roleAssignments).values({ userId: id, role, hubId });
    const res = await call("POST", "/v1/auth/sign-in", {
      identifier: email,
      password: PASSWORD,
      totpCode: currentTotp(secret),
    });
    if (res.status !== 200)
      throw new Error(`staff sign-in failed: ${JSON.stringify(res.body)}`);
    return { id, email, secret, tokens: res.body as TokenResponse };
  };

  return {
    app,
    db,
    close,
    reset,
    call,
    events,
    publisher,
    createHubRow,
    staffSession,
    mfaCipher,
  };
};
