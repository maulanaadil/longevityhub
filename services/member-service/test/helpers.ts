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
import type {
  DocumentUploadRequest,
  RegisterProfileRequest,
  RegistrationDocumentType,
  Role,
} from "@repo/contracts";
import { buildApp } from "../src/app";
import { hubRefs } from "../src/db/schema";

export const setupMember = async () => {
  const { db, close } = createDb(inject("databaseUrl"), { max: 5 });
  const keys = await createTestKeys();
  const storage = memoryDriver();
  const staffNames = new Map<string, string>();
  const coaches: {
    userId: string;
    name: string;
    email: string;
    hubId: string;
    role?: "HEALTH_COACH" | "DOKTER";
  }[] = [];
  const identity = {
    baseUrl: "http://identity",
    client: async <T>(url: string): Promise<T> => {
      const u = new URL(url);
      if (u.pathname === "/internal/staff")
        return {
          items: coaches.filter(
            (c) =>
              c.hubId === u.searchParams.get("hubId") &&
              (c.role ?? "HEALTH_COACH") === u.searchParams.get("role"),
          ),
        } as T;
      if (u.pathname === "/internal/hubs") return { items: [] } as T;
      const userId = u.pathname.split("/").at(-1) ?? "";
      return { phone: null, name: staffNames.get(userId) ?? null } as T;
    },
  };
  const deps = {
    db,
    logger: createLogger({ service: "member-test", level: "silent" }),
    calendar: { holidays: new Set<string>(), closingHour: 17 },
    screeningSlaDays: 2,
    paymentVerificationSlaDays: 1,
    baselineSlaDays: 3,
    paymentInstructions: {
      bankName: "Bank Uji",
      accountNumber: "1234567890",
      accountHolder: "Longevity Hub",
      note: "Transfer sesuai total",
    },
    storage: storage.driver,
    identity,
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
    coaches.length = 0;
    staffNames.clear();
    await db.execute(
      sql`truncate table jadwal_member, paspor_sehat, periode_membership, bukti_pembayaran, tagihan, persetujuan_member, skrining_awal, dokumen_pendaftaran, profil_member, hub_ref, log_audit, harga_paket, paket cascade`,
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

  const DOCUMENT_FILES: Record<
    RegistrationDocumentType,
    DocumentUploadRequest
  > = {
    KTP: {
      type: "KTP",
      fileName: "ktp.jpg",
      contentType: "image/jpeg",
      sizeBytes: 120_000,
    },
    VIDEO_MOTIVASI: {
      type: "VIDEO_MOTIVASI",
      fileName: "motivasi.mp4",
      contentType: "video/mp4",
      sizeBytes: 8_000_000,
    },
    DOKUMEN_KESEHATAN: {
      type: "DOKUMEN_KESEHATAN",
      fileName: "surat-dokter.jpg",
      contentType: "image/jpeg",
      sizeBytes: 200_000,
    },
  };

  /** Simulates the app: upload URL, the PUT to storage, then confirm. */
  const uploadDocument = async (
    token: string,
    type: RegistrationDocumentType,
  ) => {
    const file = DOCUMENT_FILES[type];
    const target = await call(
      "POST",
      "/v1/me/registration/documents/upload-url",
      file,
      { token },
    );
    if (target.status !== 201) return target;
    storage.put(target.body.uploadUrl.replace("memory://upload/", ""), {
      sizeBytes: file.sizeBytes,
      contentType: file.contentType,
    });
    return call(
      "POST",
      `/v1/me/registration/documents/${target.body.documentId}/confirm`,
      undefined,
      { token },
    );
  };

  let nikSequence = 0;
  /** Admin Hub's review of the motivation video and the KTP; a fresh NIK each call. */
  const verifyReview = (o: Record<string, unknown> = {}) => ({
    motivationNote: "Ingin hidup lebih sehat dan aktif bersama komunitas",
    nik: `3171${String(Date.now() % 1e6).padStart(6, "0")}${String(++nikSequence).padStart(6, "0")}`,
    identityMatches: true,
    ...o,
  });

  /** A Calon Member with KTP and motivation video, ready for Admin Hub. */
  const registerReady = async (
    token: string,
    o: Partial<RegisterProfileRequest> = {},
  ) => {
    const res = await register(token, o);
    await uploadDocument(token, "KTP");
    await uploadDocument(token, "VIDEO_MOTIVASI");
    return res;
  };

  /** A verified member with an active membership and Paspor, inserted directly (activation is covered elsewhere). */
  const activeMember = async (
    opts: {
      activatedDaysAgo?: number;
      hubId?: string;
      coach?: { userId: string; name: string };
    } = {},
  ) => {
    const m = await member();
    const hubId = opts.hubId ?? hubA;
    const reg = await register(m.token, { hubId });
    const profileId = reg.body.profileId as string;
    await db.execute(
      sql`update profil_member set status = 'TERVERIFIKASI' where id = ${profileId}`,
    );
    const pkg = randomUUID();
    await db.execute(sql`insert into paket (id, kode, nama, durasi, manfaat, termasuk, tidak_termasuk)
      values (${pkg}, ${`P-${pkg.slice(0, 6)}`}, 'Program 12 Minggu', '12 minggu', '{}', '{}', '{}')`);
    const inv = randomUUID();
    await db.execute(sql`insert into tagihan (id, nomor_tagihan, profil_id, hub_id, paket_id, kode_paket, nama_paket, periode, harga, diskon_persen, total, status, instruksi_pembayaran)
      values (${inv}, ${`INV-${inv.slice(0, 8)}`}, ${profileId}, ${hubId}, ${pkg}, 'P', 'Program 12 Minggu', 'BULANAN', 1, 0, 1, 'LUNAS', '{}'::jsonb)`);
    const activated = new Date(
      Date.now() - (opts.activatedDaysAgo ?? 0) * 86_400_000,
    );
    const membershipId = randomUUID();
    await db.execute(sql`insert into periode_membership (id, profil_id, hub_id, tagihan_id, paket_id, nama_paket, periode, mulai, berakhir, coach_user_id, coach_nama, dibuat_pada)
      values (${membershipId}, ${profileId}, ${hubId}, ${inv}, ${pkg}, 'Program 12 Minggu', 'BULANAN', current_date, current_date + 30, ${opts.coach?.userId ?? null}, ${opts.coach?.name ?? null}, ${activated})`);
    const passportId = randomUUID();
    await db.execute(sql`insert into paspor_sehat (id, nomor_paspor, profil_id, membership_id)
      values (${passportId}, ${`PS-${passportId.slice(0, 8)}`}, ${profileId}, ${membershipId})`);
    return { ...m, profileId, membershipId, passportId };
  };

  return {
    app,
    db,
    close,
    reset,
    call,
    member,
    staff,
    register,
    registerReady,
    activeMember,
    uploadDocument,
    verifyReview,
    storage,
    coaches,
    staffNames,
    hubA,
    hubB,
    deps,
  };
};
