/**
 * Development seed (P1-B08): pilot hubs + one staff user per hub role (Hub Lead, Admin CRM, Dokter, Health Coach), all with TOTP enabled.
 * Synthetic data only — refuses to run in production.
 */
import { eq } from "drizzle-orm";
import type { Role } from "@repo/contracts";
import {
  createDb,
  createFieldCipher,
  systemContext,
  uuidv7,
  withTransaction,
} from "@repo/service-kit";
import { hashPassword } from "../domain/password";
import { currentTotp, generateTotpSecret } from "../domain/totp";
import { createHub } from "../modules/hubs/service";
import { hubs } from "../modules/hubs/schema";
import { roleAssignments, users } from "../modules/users/schema";

if (process.env.NODE_ENV === "production")
  throw new Error("Seed is for development only");
const url = process.env.DATABASE_URL;
const mfaKey = process.env.MFA_ENCRYPTION_KEY;
if (!url || !mfaKey)
  throw new Error("DATABASE_URL and MFA_ENCRYPTION_KEY are required");

const password = process.env.SEED_DEV_PASSWORD ?? "Rahasia-Dev-123";
const { db, close } = createDb(url, { max: 1 });
const cipher = createFieldCipher(mfaKey);
const ctx = systemContext("identity-service");

const PILOT_HUBS = [
  {
    code: "JKT01",
    name: "Hub Jakarta Selatan (DRAF)",
    city: "Jakarta",
    timezone: "Asia/Jakarta",
  },
  {
    code: "DPS01",
    name: "Hub Denpasar (DRAF)",
    city: "Denpasar",
    timezone: "Asia/Makassar",
  },
];
const HUB_ROLES: Role[] = ["HUB_LEAD", "ADMIN_CRM", "DOKTER", "HEALTH_COACH"];
const ROLE_TITLE: Partial<Record<Role, string>> = {
  SUPER_ADMIN_IT: "Super Admin IT",
  HUB_LEAD: "Hub Lead",
  ADMIN_CRM: "Admin CRM",
  DOKTER: "Dokter",
  HEALTH_COACH: "Health Coach",
};

const hubIds: Record<string, string> = {};
for (const h of PILOT_HUBS) {
  const [existing] = await db.select().from(hubs).where(eq(hubs.code, h.code));
  hubIds[h.code] = existing ? existing.id : (await createHub(db, ctx, h)).id;
}

const created: {
  email: string;
  role: string;
  hub: string;
  totpSecret: string;
  currentCode: string;
}[] = [];
const passwordHash = await hashPassword(password);

const ensureStaff = async (
  email: string,
  role: Role,
  hubCode: string | null,
) => {
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.email, email));
  const name = `${ROLE_TITLE[role] ?? role} ${hubCode ?? "Pusat"} (DRAF)`;
  if (existing) {
    if (!existing.name)
      await db.update(users).set({ name }).where(eq(users.id, existing.id));
    return;
  }
  const { secret } = generateTotpSecret(email);
  await withTransaction(db, async (tx) => {
    const id = uuidv7();
    await tx.insert(users).values({
      id,
      email,
      name,
      passwordHash,
      status: "AKTIF",
      mfaEnabled: true,
      totpSecretEnc: cipher.encrypt(secret),
    });
    await tx
      .insert(roleAssignments)
      .values({ userId: id, role, hubId: hubCode ? hubIds[hubCode]! : null });
  });
  created.push({
    email,
    role,
    hub: hubCode ?? "-",
    totpSecret: secret,
    currentCode: currentTotp(secret),
  });
};

await ensureStaff("superadmin@longevityhub.local", "SUPER_ADMIN_IT", null);
for (const h of PILOT_HUBS) {
  for (const role of HUB_ROLES) {
    await ensureStaff(
      `${role.toLowerCase().replaceAll("_", "")}.${h.code.toLowerCase()}@longevityhub.local`,
      role,
      h.code,
    );
  }
}

console.log(`Hubs: ${JSON.stringify(hubIds)}`);
if (created.length) {
  console.log(`Staff password (all): ${password}`);
  console.table(created);
  console.log(
    "Add the TOTP secrets to an authenticator app, or compute codes with otpauth.",
  );
} else {
  console.log("Staff already seeded.");
}
await close();
