CREATE TYPE "public"."jenis_notifikasi" AS ENUM('ORDER_PROGRAM', 'PROGRAM_SIAP_DITINJAU', 'PROGRAM_DITOLAK', 'PROGRAM_DISETUJUI', 'PERLU_JADWAL_PELAKSANAAN', 'PROGRAM_BERJALAN', 'SESI_KOMUNITAS');--> statement-breakpoint
CREATE TYPE "public"."keputusan_program" AS ENUM('DISETUJUI', 'DITOLAK');--> statement-breakpoint
CREATE TYPE "public"."status_program" AS ENUM('MENUNGGU_PROGRAM', 'MENUNGGU_PERSETUJUAN', 'PERLU_REVISI', 'PILIH_COACH', 'MENUNGGU_JADWAL', 'BERJALAN');--> statement-breakpoint
ALTER TYPE "public"."jenis_jadwal" ADD VALUE 'SESI_COACHING';--> statement-breakpoint
CREATE TABLE "acara_komunitas" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hub_id" uuid NOT NULL,
	"seri_id" uuid NOT NULL,
	"mulai" timestamp with time zone NOT NULL,
	"durasi_menit" integer NOT NULL,
	"lokasi" text NOT NULL,
	"topik_edukasi" text NOT NULL,
	"latihan_bersama" text NOT NULL,
	"catatan" text,
	"status" "status_jadwal" DEFAULT 'TERJADWAL' NOT NULL,
	"dibuat_oleh" uuid NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "peserta_acara" (
	"id" uuid PRIMARY KEY NOT NULL,
	"acara_id" uuid NOT NULL,
	"profil_id" uuid NOT NULL,
	"ditugaskan_oleh" uuid NOT NULL,
	"ditugaskan_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifikasi" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"hub_id" uuid,
	"jenis" "jenis_notifikasi" NOT NULL,
	"judul" text NOT NULL,
	"isi" text NOT NULL,
	"tautan" jsonb,
	"dibaca_pada" timestamp with time zone,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "versi_program" (
	"id" uuid PRIMARY KEY NOT NULL,
	"program_id" uuid NOT NULL,
	"versi" integer NOT NULL,
	"latihan" jsonb NOT NULL,
	"pola_makan" jsonb NOT NULL,
	"nutrisi_khusus" jsonb NOT NULL,
	"catatan" text,
	"dibuat_oleh" uuid NOT NULL,
	"dibuat_oleh_nama" text NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"keputusan_member" "keputusan_program",
	"alasan_penolakan" text,
	"diputuskan_pada" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "program_member" (
	"id" uuid PRIMARY KEY NOT NULL,
	"profil_id" uuid NOT NULL,
	"hub_id" uuid NOT NULL,
	"status" "status_program" DEFAULT 'MENUNGGU_PROGRAM' NOT NULL,
	"dipesan_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"coach_user_id" uuid,
	"coach_nama" text,
	"coach_dipilih_pada" timestamp with time zone,
	"mulai" date,
	"berakhir" date,
	"dijadwalkan_oleh" uuid,
	"dijadwalkan_pada" timestamp with time zone,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "perangkat_push" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"platform" text NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "peserta_acara" ADD CONSTRAINT "peserta_acara_acara_id_acara_komunitas_id_fk" FOREIGN KEY ("acara_id") REFERENCES "public"."acara_komunitas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peserta_acara" ADD CONSTRAINT "peserta_acara_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versi_program" ADD CONSTRAINT "versi_program_program_id_program_member_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."program_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_member" ADD CONSTRAINT "program_member_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "acara_komunitas_hub_idx" ON "acara_komunitas" USING btree ("hub_id","mulai");--> statement-breakpoint
CREATE INDEX "acara_komunitas_seri_idx" ON "acara_komunitas" USING btree ("seri_id","mulai");--> statement-breakpoint
CREATE UNIQUE INDEX "peserta_acara_uq" ON "peserta_acara" USING btree ("acara_id","profil_id");--> statement-breakpoint
CREATE INDEX "peserta_acara_profil_idx" ON "peserta_acara" USING btree ("profil_id");--> statement-breakpoint
CREATE INDEX "notifikasi_user_idx" ON "notifikasi" USING btree ("user_id","dibuat_pada");--> statement-breakpoint
CREATE UNIQUE INDEX "versi_program_uq" ON "versi_program" USING btree ("program_id","versi");--> statement-breakpoint
CREATE UNIQUE INDEX "program_member_profil_uq" ON "program_member" USING btree ("profil_id");--> statement-breakpoint
CREATE INDEX "program_member_status_idx" ON "program_member" USING btree ("status","hub_id");--> statement-breakpoint
CREATE UNIQUE INDEX "perangkat_push_token_uq" ON "perangkat_push" USING btree ("token");--> statement-breakpoint
CREATE INDEX "perangkat_push_user_idx" ON "perangkat_push" USING btree ("user_id");