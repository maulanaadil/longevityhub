CREATE TYPE "public"."jenis_notifikasi" AS ENUM('ORDER_PROGRAM', 'PROGRAM_SIAP_DITINJAU', 'PROGRAM_DITOLAK', 'PROGRAM_DISETUJUI', 'PERLU_JADWAL_PELAKSANAAN', 'PROGRAM_BERJALAN', 'SESI_KOMUNITAS', 'SESI_KOMUNITAS_DIUBAH');--> statement-breakpoint
CREATE TABLE "processed_events" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifikasi" (
	"id" uuid PRIMARY KEY NOT NULL,
	"id_event_sumber" uuid NOT NULL,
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
CREATE TABLE "perangkat_push" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"platform" text NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "notifikasi_user_idx" ON "notifikasi" USING btree ("user_id","dibuat_pada");--> statement-breakpoint
CREATE UNIQUE INDEX "notifikasi_event_user_uq" ON "notifikasi" USING btree ("id_event_sumber","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "perangkat_push_token_uq" ON "perangkat_push" USING btree ("token");--> statement-breakpoint
CREATE INDEX "perangkat_push_user_idx" ON "perangkat_push" USING btree ("user_id");