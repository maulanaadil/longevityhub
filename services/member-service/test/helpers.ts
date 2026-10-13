import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { inject } from "vitest";
import { createDb, createJwtVerifier, createLogger } from "@repo/service-kit";
import { memoryDriver } from "@repo/storage";
import {
  createTestKeys,
  jsonRequest,
  TEST_AUDIENCE,
  TEST_ISSUER,
} from "@repo/service-kit/testing";
import type { RegisterProfileRequest, Role } from "@repo/contracts";
import { buildApp } from "../src/app";
import { hubRefs } from "../src/db/schema";

export const setupMember = async () => {
  const { db, close } = createDb(inject("databaseUrl"), { max: 5 });
  const keys = await createTestKeys();
  const storage = memoryDriver();
  const deps = {
    db,
    logger: createLogger({ service: "member-test", level: "silent" }),
    calendar: { holidays: new Set<string>(), closingHour: 17 },
    screeningSlaDays: 2,
    paymentVerificationSlaDays: 1,
    paymentInstructions: {
      bankName: "Bank Uji",
      accountNumber: "1234567890",
      accountHolder: "Longevity Hub",
      note: "Transfer sesuai total",
    },
    storage: storage.driver,
    identity: null,
    verifier: createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: keys.jwks,
    }),
    docs: false,
  };
  const app = buildApp(deps);

  const hubA = randomUUID();
  const hubB = randomUUID();

  const reset = async () => {
    await db.execute(
      sql`truncate table bukti_pembayaran, tagihan, persetujuan_member, skrining_awal, profil_member, hub_ref, log_audit, harga_paket, paket cascade`,
    );
    await db.insert(hubRefs).values([
      {
        hubId: hubA,
        code: "JKT01",
        name: "Hub Jakarta",
        timezone: "Asia/Jakarta",
        status: "AKTIF",
      },
      {
        hubId: hubB,
        code: "DPS01",
        name: "Hub Denpasar",
        timezone: "Asia/Makassar",
        status: "AKTIF",
      },
    ]);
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

  const member = async () => {
    const userId = randomUUID();
    const token = await keys.sign({
      sub: userId,
      roles: ["MEMBER"],
      mfa: false,
    });
    return { userId, token };
  };
  const staff = async (
    role: Role,
    hubIds: string[],
    userId: string = randomUUID(),
  ) => {
    const token = await keys.sign({
      sub: userId,
      roles: [role],
      hubIds,
      mfa: true,
    });
    return { userId, token };
  };

  const register = async (
    token: string,
    o: Partial<RegisterProfileRequest> = {},
  ) =>
    call(
      "POST",
      "/v1/me/registration",
      {
        fullName: "Siti Rahmawati",
        birthDate: "1975-04-12",
        sex: "PEREMPUAN",
        hubId: hubA,
        ...o,
      },
      { token },
    );

  return {
    app,
    db,
    close,
    reset,
    call,
    member,
    staff,
    register,
    storage,
    hubA,
    hubB,
    deps,
  };
};
