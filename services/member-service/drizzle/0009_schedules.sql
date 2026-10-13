CREATE TYPE "public"."status_jadwal" AS ENUM('TERJADWAL', 'SELESAI', 'DIBATALKAN');--> statement-breakpoint
CREATE TYPE "public"."jenis_jadwal" AS ENUM('BASELINE', 'MONITORING_MINGGU_6', 'MONITORING_MINGGU_12', 'ONBOARDING', 'KONSULTASI');--> statement-breakpoint
CREATE TABLE "jadwal_member" (
	"id" uuid PRIMARY KEY NOT NULL,
	"profil_id" uuid NOT NULL,
	"hub_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"jenis" "jenis_jadwal" NOT NULL,
	"mulai" timestamp with time zone NOT NULL,
	"durasi_menit" integer NOT NULL,
	"lokasi" text NOT NULL,
	"petugas_user_id" uuid NOT NULL,
	"petugas_nama" text NOT NULL,
	"catatan" text,
	"status" "status_jadwal" DEFAULT 'TERJADWAL' NOT NULL,
	"dibuat_oleh" uuid,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jadwal_member" ADD CONSTRAINT "jadwal_member_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jadwal_member" ADD CONSTRAINT "jadwal_member_membership_id_periode_membership_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."periode_membership"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jadwal_member_hub_idx" ON "jadwal_member" USING btree ("hub_id","status","mulai");--> statement-breakpoint
CREATE INDEX "jadwal_member_profil_idx" ON "jadwal_member" USING btree ("profil_id");