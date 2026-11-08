import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { inject } from "vitest";
import { memoryTransport } from "@repo/events";
import { createDb, createJwtVerifier, createLogger } from "@repo/service-kit";
import { memoryDriver } from "@repo/storage";
import {
  createTestKeys,
  jsonRequest,
  TEST_AUDIENCE,
  TEST_ISSUER,
} from "@repo/service-kit/testing";
import { AGREEMENT_DOCUMENTS, AgreementType } from "@repo/contracts";
import type {
  DocumentUploadRequest,
  EventEnvelope,
  EventPayload,
  RegisterProfileRequest,
  RegistrationDocumentType,
  Role,
} from "@repo/contracts";
import { buildApp } from "../src/app";
import { midtransGateway } from "../src/modules/invoices/midtrans";
import { fakeMidtrans, MIDTRANS_TEST_KEY } from "./fake-midtrans";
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
    role?: Role;
  }[] = [];
  const events = memoryTransport();
  const midtrans = fakeMidtrans();
  const logger = createLogger({ service: "member-test", level: "silent" });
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
    logger,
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
    midtrans: midtransGateway({
      serverKey: MIDTRANS_TEST_KEY,
      production: false,
      logger,
      fetch: midtrans.fetch,
    }),
    transport: events.transport,
    internalAuth: { mode: "dev" as const, allowedCallers: [] },
    verifier: createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: keys.jwks,
    }),
    docs: false,
  };
  const { app, publisher } = buildApp(deps);

  /** Notifications handed to notification-service for this user, newest first. */
  const notices = async (userId: string) => {
    await publisher.publishPending();
    return events.published
      .map((p) => p.envelope)
      .filter(
        (e): e is EventEnvelope<EventPayload<"notification.requested.v1">> =>
          e.type === "notification.requested.v1",
      )
      .filter((e) => e.data.userIds.includes(userId))
      .map((e) => e.data)
      .reverse();
  };

  const hubA = randomUUID();
  const hubB = randomUUID();

  const reset = async () => {
    coaches.length = 0;
    events.published.length = 0;
    staffNames.clear();
    midtrans.reset();
    await db.execute(
      sql`truncate table outbox, peserta_acara, acara_komunitas, versi_program, program_member, jadwal_member, paspor_sehat, periode_membership, bukti_pembayaran, transaksi_midtrans, tagihan, persetujuan_member, skrining_awal, dokumen_pendaftaran, profil_member, hub_ref, log_audit, harga_paket, paket cascade`,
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

  const passportData = {
    address: "Jl. Kemang Raya No. 1, Jakarta Selatan",
    communicationPreference: "WHATSAPP",
    emergencyContactName: "Budi Santoso",
    emergencyContactRelationship: "Suami",
    emergencyContactPhone: "0813 1111 2222",
  };

  /** Verified → Kuning → consents, optionally with passport data; plus a package to buy. */
  const consentedMember = async (opts: { passportData?: boolean } = {}) => {
    const owner = await staff("SUPER_ADMIN_IT", []);
    const pkg = await call(
      "POST",
      "/v1/packages",
      {
        code: `PKG-${Math.floor(Math.random() * 1e6)}`,
        name: "Membership",
        duration: "1 bulan",
        benefits: ["Coaching"],
        prices: [{ period: "BULANAN", price: 750_000 }],
      },
      { token: owner.token },
    );
    const m = await member();
    const reg = await registerReady(m.token);
    const admin = await staff("ADMIN_CRM", [hubA]);
    const verified = await call(
      "POST",
      `/v1/registrations/${reg.body.profileId}/verify`,
      verifyReview(),
      { token: admin.token },
    );
    await call(
      "PUT",
      "/v1/me/screening/health-info",
      {
        complaintsGoals: "Ingin bugar",
        medicalHistory: "-",
        medicationsAllergies: "-",
        activityLimitations: "-",
        redFlags: [],
      },
      { token: m.token },
    );
    const doctor = await staff("DOKTER", [hubA]);
    await call(
      "POST",
      `/v1/screenings/${verified.body.screening.screeningId}/decision`,
      {
        anamnesis: {
          complaintsGoals: "Ingin lebih bugar",
          relevantHistory: "",
          medicationsAllergies: "",
        },
        examination: "TD 120/80",
        clinicalAssessment: "Sehat",
        healthStatus: "HIJAU",
        directive: "LANJUT_ASESMEN",
      },
      { token: doctor.token },
    );
    await call(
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
      { token: m.token },
    );
    if (opts.passportData !== false)
      await call("PUT", "/v1/me/passport-data", passportData, {
        token: m.token,
      });
    return {
      ...m,
      admin,
      profileId: reg.body.profileId as string,
      packageId: pkg.body.packageId as string,
    };
  };

  /** Creates the invoice and uploads a proof; returns the invoice id, ready for Admin Hub to verify. */
  const preparePayment = async (
    m: Pick<Awaited<ReturnType<typeof consentedMember>>, "token" | "packageId">,
  ) => {
    const inv = await call(
      "POST",
      "/v1/me/invoices",
      { packageId: m.packageId, period: "BULANAN" },
      { token: m.token },
    );
    const up = await call(
      "POST",
      `/v1/me/invoices/${inv.body.invoiceId}/proofs/upload-url`,
      { fileName: "transfer.jpg", contentType: "image/jpeg", sizeBytes: 1000 },
      { token: m.token },
    );
    storage.put(new URL(up.body.uploadUrl).pathname.slice(1), {
      sizeBytes: 1000,
      contentType: "image/jpeg",
    });
    await call(
      "POST",
      `/v1/me/invoices/${inv.body.invoiceId}/proofs/${up.body.proofId}/confirm`,
      undefined,
      { token: m.token },
    );
    return inv.body.invoiceId as string;
  };

  const payInFull = async (
    m: Pick<
      Awaited<ReturnType<typeof consentedMember>>,
      "token" | "admin" | "packageId"
    >,
  ) =>
    call("POST", `/v1/invoices/${await preparePayment(m)}/verify`, undefined, {
      token: m.admin.token,
    });

  return {
    app,
    publisher,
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
    notices,
    staffNames,
    passportData,
    consentedMember,
    payInFull,
    preparePayment,
    hubA,
    hubB,
    midtrans,
    deps,
  };
};
