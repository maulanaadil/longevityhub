/**
 * Phase 1 demo (P1-G06): runs the whole registration journey against a running stack.
 *
 *   bun run infra:up && bun run seed && bun run dev   # in another terminal
 *   DEMO_ADMIN_TOTP_SECRET=<secret of admincrm.jkt01 from the seed output> bun run --cwd apps/gateway demo
 *
 * Non-Member signs up → Calon Member fills in & submits → Admin CRM requests a fix →
 * member fixes & resubmits → Admin approves → Member ID.
 */
import { randomUUID } from "node:crypto";
import { currentTotp } from "identity-service/internals";

const BASE = process.env.GATEWAY_URL ?? "http://localhost:8080";
const ADMIN_EMAIL =
  process.env.DEMO_ADMIN_EMAIL ?? "admincrm.jkt01@longevityhub.local";
const ADMIN_SECRET = process.env.DEMO_ADMIN_TOTP_SECRET;
const STAFF_PASSWORD = process.env.SEED_DEV_PASSWORD ?? "Rahasia-Dev-123";
const MEMBER_PASSWORD = "Member-Demo-2026!";

if (!ADMIN_SECRET)
  throw new Error("Set DEMO_ADMIN_TOTP_SECRET (from the identity seed output)");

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

const phone = `0812${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

step(`Non-Member signs up with ${phone}`);
const signUp = await api("POST", "/v1/auth/sign-up", {
  phone,
  password: MEMBER_PASSWORD,
});
const member = signUp.accessToken as string;

step("Calon Member registration is created");
let reg = await api("POST", "/v1/me/registration", undefined, member);
console.log(
  `  status=${reg.status} gaps=${reg.gaps.map((g: Json) => g.code).join(",")}`,
);

const hubs = await api("GET", "/v1/hubs");
const hub = hubs.items.find((h: Json) => h.code === "JKT01") ?? hubs.items[0];

step(`Fills in the registration (hub ${hub.code})`);
const put = (section: string, body: unknown) =>
  api("PUT", `/v1/me/registration/sections/${section}`, body, member);
await put("hub", { hubId: hub.id });
await put("identity", {
  fullName: `Demo Member ${Math.floor(Math.random() * 1000)}`,
  birthDate: `19${50 + Math.floor(Math.random() * 49)}-0${1 + Math.floor(Math.random() * 9)}-1${Math.floor(Math.random() * 9)}`,
  sex: "PEREMPUAN",
  identityType: "KTP",
  identityNumber: `3171${String(Math.floor(Math.random() * 1e12)).padStart(12, "0")}`,
});
await put("address", {
  address: "Jl. Kemang Raya No. 1",
  city: "Jakarta Selatan",
  province: "DKI Jakarta",
});
await put("preferences", { preferredChannel: "WHATSAPP", language: "id" });
await put("interest", {
  referralSource: "KOMUNITAS",
  interestedPackage: "Program Sehat Metabolisme 12 Minggu",
});
await api(
  "POST",
  "/v1/me/registration/emergency-contacts",
  {
    name: "Kontak Darurat",
    relationship: "Saudara",
    phone: `0813${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
  },
  member,
);

step("Uploads the identity document via the signed URL");
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);
const upload = await api(
  "POST",
  "/v1/me/registration/documents/upload-url",
  {
    type: "IDENTITAS",
    fileName: "ktp.png",
    contentType: "image/png",
    sizeBytes: pixel.length,
  },
  member,
);
const put1 = await fetch(upload.uploadUrl, {
  method: upload.method,
  headers: upload.headers,
  body: pixel,
});
if (!put1.ok) throw new Error(`upload failed ${put1.status}`);
await api(
  "POST",
  `/v1/me/registration/documents/${upload.documentId}/confirm`,
  undefined,
  member,
);

step("Decides consents (declines optional FOTO)");
const texts = await api("GET", "/v1/consent-texts", undefined, member);
reg = await api(
  "POST",
  "/v1/me/registration/consents",
  {
    decisions: texts.items.map((t: Json) => ({
      consentTextId: t.id,
      decision: t.type === "FOTO" ? "TIDAK_SETUJU" : "SETUJU",
    })),
  },
  member,
);
console.log(`  open member gaps: ${reg.gaps.length}`);

step("Submits for review");
reg = await api("POST", "/v1/me/registration/submit", undefined, member);
console.log(`  status=${reg.status} reviewDueAt=${reg.reviewDueAt}`);

step(`Admin CRM signs in (${ADMIN_EMAIL})`);
const admin = (
  await api("POST", "/v1/auth/sign-in", {
    identifier: ADMIN_EMAIL,
    password: STAFF_PASSWORD,
    totpCode: currentTotp(ADMIN_SECRET),
  })
).accessToken as string;
const queue = await api("GET", "/v1/registrations", undefined, admin);
const pid = reg.profileId as string;
console.log(
  `  queue size=${queue.items.length}, contains this registration: ${queue.items.some((i: Json) => i.profileId === pid)}`,
);

step("Admin claims and requests a fix on the address");
await api("POST", `/v1/registrations/${pid}/claim`, undefined, admin);
await api(
  "POST",
  `/v1/registrations/${pid}/request-fixes`,
  { notes: { address: "Mohon lengkapi nomor RT/RW" } },
  admin,
);

step("Member fixes the address and resubmits");
await put("address", {
  address: "Jl. Kemang Raya No. 1 RT 01/RW 02",
  city: "Jakarta Selatan",
  province: "DKI Jakarta",
});
reg = await api("POST", "/v1/me/registration/submit", undefined, member);

step("Admin verifies contact, identity, teach-back and approves");
await api("POST", `/v1/registrations/${pid}/claim`, undefined, admin);
await api(
  "POST",
  `/v1/registrations/${pid}/contact-logs`,
  { channel: "WHATSAPP", outcome: "Nomor aktif", contactVerified: true },
  admin,
);
await api(
  "POST",
  `/v1/registrations/${pid}/identity-check`,
  { checked: true },
  admin,
);
await api(
  "POST",
  `/v1/registrations/${pid}/teach-back`,
  { understood: true },
  admin,
);
const approved = await api(
  "POST",
  `/v1/registrations/${pid}/approve`,
  undefined,
  admin,
);

step("Member checks their profile");
const refreshed = await api("POST", "/v1/auth/refresh", {
  refreshToken: signUp.refreshToken,
});
const me = await api("GET", "/v1/me", undefined, refreshed.accessToken);
console.log(
  `  status=${me.registration.data.status} memberNumber=${me.registration.data.memberNumber} (approved ${approved.memberNumber})`,
);
console.log("\n✅ Phase 1 journey completed");
