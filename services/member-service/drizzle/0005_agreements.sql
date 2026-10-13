CREATE TYPE "public"."jenis_persetujuan" AS ENUM('HAK_KEWAJIBAN', 'PRIVASI_DATA', 'KEIKUTSERTAAN_PROGRAM', 'KANAL_KOMUNITAS');--> statement-breakpoint
CREATE TABLE "persetujuan_member" (
	"id" uuid PRIMARY KEY NOT NULL,
	"profil_id" uuid NOT NULL,
	"jenis" "jenis_persetujuan" NOT NULL,
	"versi_dokumen" text NOT NULL,
	"disetujui" boolean NOT NULL,
	"butir_disetujui" text[] NOT NULL,
	"catatan" text,
	"diputuskan_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "persetujuan_member" ADD CONSTRAINT "persetujuan_member_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "persetujuan_member_profil_idx" ON "persetujuan_member" USING btree ("profil_id","jenis");