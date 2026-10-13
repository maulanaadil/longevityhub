CREATE TYPE "public"."status_registrasi" AS ENUM('MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK');--> statement-breakpoint
CREATE TYPE "public"."keputusan_skrining" AS ENUM('LAYAK', 'LAYAK_BERSYARAT', 'DITUNDA', 'DIRUJUK');--> statement-breakpoint
CREATE TYPE "public"."status_skrining" AS ENUM('MENUNGGU_SKRINING', 'SELESAI');--> statement-breakpoint
CREATE TYPE "public"."jenis_kelamin" AS ENUM('LAKI_LAKI', 'PEREMPUAN');--> statement-breakpoint
CREATE TABLE "log_audit" (
	"id" uuid PRIMARY KEY NOT NULL,
	"terjadi_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"sumber" text NOT NULL,
	"aktor_user_id" uuid,
	"aktor_peran" text,
	"hub_id" uuid,
	"aksi" text NOT NULL,
	"entitas" text NOT NULL,
	"entitas_id" text NOT NULL,
	"sebelum" jsonb,
	"sesudah" jsonb,
	"alasan" text,
	"request_id" text
);
--> statement-breakpoint
CREATE TABLE "hub_ref" (
	"hub_id" uuid PRIMARY KEY NOT NULL,
	"kode" text NOT NULL,
	"nama" text NOT NULL,
	"zona_waktu" text NOT NULL,
	"status" text NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profil_member" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"hub_id" uuid NOT NULL,
	"status" "status_registrasi" DEFAULT 'MENUNGGU_VERIFIKASI' NOT NULL,
	"nomor_member" text,
	"nama_lengkap" text NOT NULL,
	"tanggal_lahir" date NOT NULL,
	"jenis_kelamin" "jenis_kelamin" NOT NULL,
	"telepon" text,
	"diverifikasi_pada" timestamp with time zone,
	"diverifikasi_oleh" uuid,
	"alasan_penolakan" text,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skrining_awal" (
	"id" uuid PRIMARY KEY NOT NULL,
	"profil_id" uuid NOT NULL,
	"hub_id" uuid NOT NULL,
	"status" "status_skrining" DEFAULT 'MENUNGGU_SKRINING' NOT NULL,
	"tenggat" timestamp with time zone NOT NULL,
	"keputusan" "keputusan_skrining",
	"catatan_kesehatan" text,
	"alasan" text,
	"pembatasan" text,
	"dokter_id" uuid,
	"diputuskan_pada" timestamp with time zone,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "skrining_awal" ADD CONSTRAINT "skrining_awal_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "log_audit_entitas_idx" ON "log_audit" USING btree ("entitas","entitas_id");--> statement-breakpoint
CREATE INDEX "log_audit_waktu_idx" ON "log_audit" USING btree ("terjadi_pada");--> statement-breakpoint
CREATE UNIQUE INDEX "profil_member_user_uq" ON "profil_member" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profil_member_nomor_uq" ON "profil_member" USING btree ("nomor_member") WHERE "profil_member"."nomor_member" is not null;--> statement-breakpoint
CREATE INDEX "profil_member_status_idx" ON "profil_member" USING btree ("status","hub_id");--> statement-breakpoint
CREATE UNIQUE INDEX "skrining_awal_profil_uq" ON "skrining_awal" USING btree ("profil_id");--> statement-breakpoint
CREATE INDEX "skrining_awal_status_idx" ON "skrining_awal" USING btree ("status","hub_id","tenggat");