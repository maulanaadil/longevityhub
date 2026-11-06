import type { PaymentInstructions } from "@repo/contracts";
import { tstz, id } from "@repo/service-kit";
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { timestamps } from "../../db/schema";
import { billingPeriodEnum, packages } from "../packages/schema";
import { profiles } from "../registration/schema";

export const invoiceStatusEnum = pgEnum("status_tagihan", [
  "MENUNGGU_PEMBAYARAN",
  "MENUNGGU_VERIFIKASI",
  "LUNAS",
  "DIBATALKAN",
]);

export const proofStatusEnum = pgEnum("status_bukti", [
  "MENUNGGU_VERIFIKASI",
  "DITERIMA",
  "DITOLAK",
]);

/** Invoice with a snapshot of package, price and payment account at the time it was issued (SOP langkah 9). */
export const invoices = pgTable(
  "tagihan",
  {
    id: id(),
    invoiceNumber: text("nomor_tagihan").notNull(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    packageId: uuid("paket_id")
      .notNull()
      .references(() => packages.id),
    packageCode: text("kode_paket").notNull(),
    packageName: text("nama_paket").notNull(),
    period: billingPeriodEnum("periode").notNull(),
    price: integer("harga").notNull(),
    discountPercent: integer("diskon_persen").notNull(),
    total: integer("total").notNull(),
    status: invoiceStatusEnum("status")
      .notNull()
      .default("MENUNGGU_PEMBAYARAN"),
    paymentInstructions: jsonb("instruksi_pembayaran")
      .$type<PaymentInstructions>()
      .notNull(),
    verificationDueAt: tstz("tenggat_verifikasi"),
    paidAt: tstz("lunas_pada"),
    paidVerifiedBy: uuid("lunas_diverifikasi_oleh"),
    cancelledAt: tstz("dibatalkan_pada"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("tagihan_nomor_uq").on(t.invoiceNumber),
    uniqueIndex("tagihan_terbuka_uq")
      .on(t.profileId)
      .where(
        sql`${t.status} in ('MENUNGGU_PEMBAYARAN', 'MENUNGGU_VERIFIKASI')`,
      ),
    index("tagihan_status_idx").on(t.status, t.hubId),
  ],
);

/** Proof of transfer; a row is created with the upload URL and counts only once the upload is confirmed. */
export const paymentProofs = pgTable(
  "bukti_pembayaran",
  {
    id: id(),
    invoiceId: uuid("tagihan_id")
      .notNull()
      .references(() => invoices.id),
    objectKey: text("object_key").notNull(),
    fileName: text("nama_file").notNull(),
    contentType: text("tipe_mime").notNull(),
    sizeBytes: integer("ukuran_byte").notNull(),
    status: proofStatusEnum("status").notNull().default("MENUNGGU_VERIFIKASI"),
    uploadedAt: tstz("diunggah_pada"),
    rejectionReason: text("alasan_penolakan"),
    reviewedBy: uuid("diperiksa_oleh"),
    reviewedAt: tstz("diperiksa_pada"),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [index("bukti_pembayaran_tagihan_idx").on(t.invoiceId)],
);
