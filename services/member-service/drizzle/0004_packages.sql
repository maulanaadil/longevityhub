CREATE TYPE "public"."periode_tagihan" AS ENUM('BULANAN', 'TAHUNAN');--> statement-breakpoint
CREATE TABLE "harga_paket" (
	"id" uuid PRIMARY KEY NOT NULL,
	"paket_id" uuid NOT NULL,
	"periode" "periode_tagihan" NOT NULL,
	"harga" integer NOT NULL,
	"diskon_persen" integer DEFAULT 0 NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paket" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kode" text NOT NULL,
	"nama" text NOT NULL,
	"deskripsi" text DEFAULT '' NOT NULL,
	"durasi" text NOT NULL,
	"jadwal" text DEFAULT '' NOT NULL,
	"manfaat" text[] NOT NULL,
	"termasuk" text[] NOT NULL,
	"tidak_termasuk" text[] NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"urutan" integer DEFAULT 0 NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "harga_paket" ADD CONSTRAINT "harga_paket_paket_id_paket_id_fk" FOREIGN KEY ("paket_id") REFERENCES "public"."paket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "harga_paket_periode_uq" ON "harga_paket" USING btree ("paket_id","periode");--> statement-breakpoint
CREATE UNIQUE INDEX "paket_kode_uq" ON "paket" USING btree ("kode");