CREATE TYPE "public"."status_data_baseline" AS ENUM('TERSEDIA', 'BELUM_DIUKUR', 'TIDAK_BERLAKU');--> statement-breakpoint
CREATE TYPE "public"."domain_baseline" AS ENUM('INDEKS_TUBUH', 'AKTIVITAS_HARIAN', 'EXERCISE_KEMAMPUAN_FISIK', 'TIDUR', 'POLA_MAKAN', 'NUTRISI_KHUSUS', 'STATUS_PSIKOLOGIS', 'SOCIAL_ENGAGEMENT');--> statement-breakpoint
CREATE TABLE "baseline_paspor" (
	"id" uuid PRIMARY KEY NOT NULL,
	"paspor_id" uuid NOT NULL,
	"domain" "domain_baseline" NOT NULL,
	"versi" integer NOT NULL,
	"status_data" "status_data_baseline" NOT NULL,
	"temuan" text,
	"tanggal_ukur" date,
	"sumber" text,
	"alasan" text,
	"alasan_perubahan" text,
	"diisi_oleh" uuid NOT NULL,
	"diisi_oleh_nama" text NOT NULL,
	"divalidasi_oleh" uuid,
	"divalidasi_oleh_nama" text,
	"divalidasi_pada" timestamp with time zone,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "baseline_paspor" ADD CONSTRAINT "baseline_paspor_paspor_id_paspor_sehat_id_fk" FOREIGN KEY ("paspor_id") REFERENCES "public"."paspor_sehat"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "baseline_paspor_versi_uq" ON "baseline_paspor" USING btree ("paspor_id","domain","versi");