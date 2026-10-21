ALTER TYPE "public"."jenis_dokumen" ADD VALUE 'DOKUMEN_KESEHATAN';--> statement-breakpoint
ALTER TABLE "profil_member" ADD COLUMN "diajukan_ulang_pada" timestamp with time zone;