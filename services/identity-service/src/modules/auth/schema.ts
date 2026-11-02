import { baseColumns, tstz } from "@repo/service-kit";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../users/schema";

/** Staff-assisted password reset links (no OTP channel in Phase 1). */
export const passwordResets = pgTable(
  "reset_kata_sandi",
  {
    ...baseColumns(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    tokenHash: text("token_hash").notNull(),
    expiresAt: tstz("kedaluwarsa_pada").notNull(),
    usedAt: tstz("dipakai_pada"),
  },
  (t) => [uniqueIndex("reset_kata_sandi_token_uq").on(t.tokenHash)],
);

/** Refresh-token sessions with rotation; reuse of a rotated token revokes the family. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    familyId: uuid("family_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    tokenVersion: integer("token_version").notNull(),
    mfa: boolean("mfa").notNull(),
    expiresAt: tstz("expires_at").notNull(),
    rotatedAt: tstz("rotated_at"),
    revokedAt: tstz("revoked_at"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    userAgent: text("user_agent"),
  },
  (t) => [
    uniqueIndex("sessions_token_uq").on(t.tokenHash),
    index("sessions_user_idx").on(t.userId),
  ],
);

/** Dev-only persisted signing key (production keys come from Secret Manager). */
export const signingKeys = pgTable("signing_keys", {
  kid: text("kid").primaryKey(),
  privateJwk: jsonb("private_jwk").notNull(),
  publicJwk: jsonb("public_jwk").notNull(),
  createdAt: tstz("created_at").notNull().defaultNow(),
});
