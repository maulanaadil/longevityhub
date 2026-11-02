/**
 * Phase 1 demo (P1-G06): runs the whole journey against a running stack.
 *
 *   bun run infra:up && bun run seed && bun run dev   # in another terminal
 *   DEMO_ADMIN_TOTP_SECRET=<admincrm.jkt01> DEMO_DOCTOR_TOTP_SECRET=<dokter.jkt01> bun run --cwd apps/gateway demo
 *
 * Non-Member signs up through onboarding → Calon Member → Admin hub verifies (Member ID + skrining awal)
 * → member fills the health info → Dokter fills the screening result (Hijau/Kuning/Merah).
 */
import { randomUUID } from "node:crypto";
import { currentTotp } from "identity-service/internals";

const BASE = process.env.GATEWAY_URL ?? "http://localhost:8080";
const ADMIN_EMAIL =
  process.env.DEMO_ADMIN_EMAIL ?? "admincrm.jkt01@longevityhub.local";
const DOCTOR_EMAIL =
  process.env.DEMO_DOCTOR_EMAIL ?? "dokter.jkt01@longevityhub.local";
const ADMIN_SECRET = process.env.DEMO_ADMIN_TOTP_SECRET;
const DOCTOR_SECRET = process.env.DEMO_DOCTOR_TOTP_SECRET;
const STAFF_PASSWORD = process.env.SEED_DEV_PASSWORD ?? "Rahasia-Dev-123";
const MEMBER_PASSWORD = "Member-Demo-2026!";

if (!ADMIN_SECRET || !DOCTOR_SECRET)
  throw new Error(
    "Set DEMO_ADMIN_TOTP_SECRET and DEMO_DOCTOR_TOTP_SECRET (from the identity seed output)",
  );

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const api = async (
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<Json> => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const json = text ? (JSON.parse(text) as Json) : {};
  if (!res.ok)
    throw new Error(
      `${method} ${path} → ${res.status} ${JSON.stringify(json)}`,
    );
  return json;
};

const step = (msg: string) => console.log(`\n▶ ${msg}`);

const staffSignIn = async (identifier: string, secret: string) =>
  (
    await api("POST", "/v1/auth/sign-in", {
      identifier,
      password: STAFF_PASSWORD,
      totpCode: currentTotp(secret),
    })
  ).accessToken as string;

const phone = `0812${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

step(`Non-Member signs up with ${phone}`);
const signUp = await api("POST", "/v1/auth/sign-up", {
  phone,
  password: MEMBER_PASSWORD,
});
const member = signUp.accessToken as string;

const hubs = await api("GET", "/v1/hubs");
const hub = hubs.items.find((h: Json) => h.code === "JKT01") ?? hubs.items[0];

step(`Sends the onboarding data (hub ${hub.code})`);
const reg = await api(
  "POST",
  "/v1/me/registration",
  {
    fullName: `Demo Member ${Math.floor(Math.random() * 1000)}`,
    birthDate: "1975-04-12",
    sex: "PEREMPUAN",
    hubId: hub.id,
  },
  member,
);
console.log(`  status=${reg.status}`);
const pid = reg.profileId as string;

step(`Admin hub signs in (${ADMIN_EMAIL}) and verifies`);
const admin = await staffSignIn(ADMIN_EMAIL, ADMIN_SECRET);
const queue = await api("GET", "/v1/registrations", undefined, admin);
console.log(
  `  queue size=${queue.items.length}, contains this member: ${queue.items.some((i: Json) => i.profileId === pid)}`,
);
const verified = await api(
  "POST",
  `/v1/registrations/${pid}/verify`,
  undefined,
  admin,
);
console.log(
  `  memberNumber=${verified.memberNumber} skrining due=${verified.screening.dueAt}`,
);

step("Member fills in the initial health information");
await api(
  "PUT",
  "/v1/me/screening/health-info",
  {
    complaintsGoals: "Ingin menurunkan tekanan darah",
    medicalHistory: "Hipertensi sejak 2020",
    medicationsAllergies: "Amlodipin 5 mg",
    activityLimitations: "Nyeri lutut saat naik tangga",
    redFlags: [],
  },
  member,
);

step(`Doctor signs in (${DOCTOR_EMAIL}) and fills the screening result`);
const doctor = await staffSignIn(DOCTOR_EMAIL, DOCTOR_SECRET);
const decided = await api(
  "POST",
  `/v1/screenings/${verified.screening.screeningId}/decision`,
  {
    anamnesis: {
      complaintsGoals: "Ingin menurunkan tekanan darah",
      relevantHistory: "Hipertensi sejak 2020",
      medicationsAllergies: "Amlodipin 5 mg",
    },
    examination: "TD 150/95 mmHg, BMI 29",
    clinicalAssessment: "Hipertensi grade 1 terkontrol obat",
    healthStatus: "KUNING",
    directive: "LANJUT_DENGAN_MONITORING",
    directiveNotes: "Pantau tekanan darah tiap minggu",
  },
  doctor,
);
console.log(`  status=${decided.healthStatus} kelayakan=${decided.eligibility}`);

step("Member checks their profile");
const refreshed = await api("POST", "/v1/auth/refresh", {
  refreshToken: signUp.refreshToken,
});
const me = await api("GET", "/v1/me", undefined, refreshed.accessToken);
console.log(
  `  status=${me.registration.data.status} memberNumber=${me.registration.data.memberNumber} skrining=${me.registration.data.screening.healthStatus}`,
);
console.log("\n✅ Phase 1 journey completed");
