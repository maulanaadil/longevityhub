CREATE TYPE "public"."kehadiran" AS ENUM('HADIR', 'TIDAK_HADIR', 'IZIN');--> statement-breakpoint
ALTER TABLE "peserta_acara" ADD COLUMN "kehadiran" "kehadiran";--> statement-breakpoint
ALTER TABLE "peserta_acara" ADD COLUMN "kehadiran_dicatat_oleh" uuid;--> statement-breakpoint
ALTER TABLE "peserta_acara" ADD COLUMN "kehadiran_dicatat_pada" timestamp with time zone;