CREATE TYPE "public"."status_tagihan" AS ENUM('MENUNGGU_PEMBAYARAN', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DIBATALKAN');--> statement-breakpoint
CREATE TYPE "public"."status_bukti" AS ENUM('MENUNGGU_VERIFIKASI', 'DITERIMA', 'DITOLAK');--> statement-breakpoint
CREATE TABLE "tagihan" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nomor_tagihan" text NOT NULL,
	"profil_id" uuid NOT NULL,
	"hub_id" uuid NOT NULL,
	"paket_id" uuid NOT NULL,
	"kode_paket" text NOT NULL,
	"nama_paket" text NOT NULL,
	"periode" "periode_tagihan" NOT NULL,
	"harga" integer NOT NULL,
	"diskon_persen" integer NOT NULL,
	"total" integer NOT NULL,
	"status" "status_tagihan" DEFAULT 'MENUNGGU_PEMBAYARAN' NOT NULL,
	"instruksi_pembayaran" jsonb NOT NULL,
	"tenggat_verifikasi" timestamp with time zone,
	"lunas_pada" timestamp with time zone,
	"lunas_diverifikasi_oleh" uuid,
	"dibatalkan_pada" timestamp with time zone,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bukti_pembayaran" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tagihan_id" uuid NOT NULL,
	"object_key" text NOT NULL,
	"nama_file" text NOT NULL,
	"tipe_mime" text NOT NULL,
	"ukuran_byte" integer NOT NULL,
	"status" "status_bukti" DEFAULT 'MENUNGGU_VERIFIKASI' NOT NULL,
	"diunggah_pada" timestamp with time zone,
	"alasan_penolakan" text,
	"diperiksa_oleh" uuid,
	"diperiksa_pada" timestamp with time zone,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tagihan" ADD CONSTRAINT "tagihan_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tagihan" ADD CONSTRAINT "tagihan_paket_id_paket_id_fk" FOREIGN KEY ("paket_id") REFERENCES "public"."paket"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bukti_pembayaran" ADD CONSTRAINT "bukti_pembayaran_tagihan_id_tagihan_id_fk" FOREIGN KEY ("tagihan_id") REFERENCES "public"."tagihan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tagihan_nomor_uq" ON "tagihan" USING btree ("nomor_tagihan");--> statement-breakpoint
CREATE UNIQUE INDEX "tagihan_terbuka_uq" ON "tagihan" USING btree ("profil_id") WHERE "tagihan"."status" in ('MENUNGGU_PEMBAYARAN', 'MENUNGGU_VERIFIKASI');--> statement-breakpoint
CREATE INDEX "tagihan_status_idx" ON "tagihan" USING btree ("status","hub_id");--> statement-breakpoint
CREATE INDEX "bukti_pembayaran_tagihan_idx" ON "bukti_pembayaran" USING btree ("tagihan_id");