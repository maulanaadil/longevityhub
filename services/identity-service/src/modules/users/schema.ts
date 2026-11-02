import { baseColumns, tstz } from "@repo/service-kit";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { hubs } from "../hubs/schema";

export const accountStatusEnum = pgEnum("status_akun", [
  "DIUNDANG",
  "AKTIF",
  "TERKUNCI",
  "NONAKTIF",
]);

export const roleEnum = pgEnum("peran", [
  "SUPER_ADMIN_IT",
  "HUB_LEAD",
  "ADMIN_CRM",
  "DOKTER",
  "HEALTH_COACH",
  "FINANCE",
  "MEMBER",
]);

/** Account (login identity). Members may have no email (SRS M2.2). */
export const users = pgTable(
  "pengguna",
  {
    ...baseColumns(),
    phone: text("telepon"),
    email: text("email"),
    /** Staff display name (printed on the Paspor Sehat for the Health Coach); members keep theirs in member-service. */
    name: text("nama"),
    passwordHash: text("hash_kata_sandi"),
    status: accountStatusEnum("status_akun").notNull(),
    tokenVersion: integer("versi_token").notNull().default(1),
    memberProfileId: uuid("profil_member_id"),
    mfaEnabled: boolean("mfa_aktif").notNull().default(false),
    totpSecretEnc: text("rahasia_totp_enc"),
    failedSignIns: integer("gagal_masuk").notNull().default(0),
    lockedUntil: tstz("terkunci_sampai"),
    lastSignInAt: tstz("terakhir_masuk_pada"),
  },
  (t) => [
    uniqueIndex("pengguna_telepon_uq")
      .on(t.phone)
      .where(sql`${t.phone} is not null`),
    uniqueIndex("pengguna_email_uq")
      .on(t.email)
      .where(sql`${t.email} is not null`),
    uniqueIndex("pengguna_profil_member_uq")
      .on(t.memberProfileId)
      .where(sql`${t.memberProfileId} is not null`),
  ],
);

export const roleAssignments = pgTable(
  "penugasan_peran",
  {
    ...baseColumns(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    role: roleEnum("peran").notNull(),
    hubId: uuid("hub_id").references(() => hubs.id),
    effectiveFrom: tstz("berlaku_mulai").notNull().defaultNow(),
    effectiveTo: tstz("berlaku_sampai"),
    assignedBy: uuid("ditugaskan_oleh"),
    revokedAt: tstz("dicabut_pada"),
    revokeReason: text("alasan_pencabutan"),
  },
  (t) => [
    uniqueIndex("penugasan_peran_aktif_uq")
      .on(
        t.userId,
        t.role,
        sql`coalesce(${t.hubId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      )
      .where(sql`${t.revokedAt} is null`),
    index("penugasan_peran_hub_idx").on(t.hubId),
  ],
);

/** Staff invitations (single use, 72 h). */
export const invitations = pgTable(
  "undangan",
  {
    ...baseColumns(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    role: roleEnum("peran").notNull(),
    hubId: uuid("hub_id"),
    tokenHash: text("token_hash").notNull(),
    expiresAt: tstz("kedaluwarsa_pada").notNull(),
    acceptedAt: tstz("diterima_pada"),
  },
  (t) => [uniqueIndex("undangan_token_uq").on(t.tokenHash)],
);
