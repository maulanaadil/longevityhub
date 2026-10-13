CREATE TYPE "public"."status_kesehatan" AS ENUM('HIJAU', 'KUNING', 'MERAH');--> statement-breakpoint
CREATE TYPE "public"."arahan_skrining" AS ENUM('LANJUT_ASESMEN', 'LANJUT_DENGAN_MONITORING', 'TUNDA', 'RUJUK', 'TINDAK_LANJUT');--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "keluhan_tujuan" text;--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "riwayat_kesehatan" text;--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "obat_suplemen_alergi" text;--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "keterbatasan_aktivitas" text;--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "tanda_bahaya" text[];--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "diisi_member_pada" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "pemeriksaan_hasil" text;--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "pertimbangan_klinis" text;--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "status_kesehatan" "status_kesehatan";--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "arahan" "arahan_skrining";--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "catatan_arahan" text;--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD COLUMN "lokasi" text;