CREATE TYPE "public"."jenis_dokumen" AS ENUM('KTP', 'VIDEO_MOTIVASI');--> statement-breakpoint
ALTER TYPE "public"."jenis_jadwal" ADD VALUE 'SKRINING' BEFORE 'BASELINE';--> statement-breakpoint
CREATE TABLE "dokumen_pendaftaran" (
	"id" uuid PRIMARY KEY NOT NULL,
	"profil_id" uuid NOT NULL,
	"jenis" "jenis_dokumen" NOT NULL,
	"object_key" text NOT NULL,
	"nama_file" text NOT NULL,
	"tipe_mime" text NOT NULL,
	"ukuran_byte" integer NOT NULL,
	"diunggah_pada" timestamp with time zone,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jadwal_member" ALTER COLUMN "membership_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "dokumen_pendaftaran" ADD CONSTRAINT "dokumen_pendaftaran_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dokumen_pendaftaran_profil_idx" ON "dokumen_pendaftaran" USING btree ("profil_id","jenis");