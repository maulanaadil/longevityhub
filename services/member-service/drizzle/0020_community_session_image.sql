ALTER TYPE "public"."jenis_notifikasi" ADD VALUE 'SESI_KOMUNITAS_DIUBAH';--> statement-breakpoint
CREATE TABLE "gambar_acara_komunitas" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hub_id" uuid NOT NULL,
	"object_key" text NOT NULL,
	"tipe_mime" text NOT NULL,
	"ukuran_byte" integer NOT NULL,
	"diunggah_pada" timestamp with time zone,
	"dibuat_oleh" uuid NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "acara_komunitas" ADD COLUMN "gambar_id" uuid;--> statement-breakpoint
ALTER TABLE "acara_komunitas" ADD CONSTRAINT "acara_komunitas_gambar_id_gambar_acara_komunitas_id_fk" FOREIGN KEY ("gambar_id") REFERENCES "public"."gambar_acara_komunitas"("id") ON DELETE no action ON UPDATE no action;