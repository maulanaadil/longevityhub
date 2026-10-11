CREATE TYPE "public"."keputusan_persetujuan" AS ENUM('SETUJU', 'TIDAK_SETUJU');--> statement-breakpoint
CREATE TYPE "public"."metode_persetujuan" AS ENUM('DIGITAL', 'KERTAS', 'LISAN_TERCATAT');--> statement-breakpoint
CREATE TYPE "public"."penandatangan" AS ENUM('MEMBER', 'WALI');--> statement-breakpoint
CREATE TYPE "public"."jenis_persetujuan" AS ENUM('PRIVASI', 'KOMUNIKASI', 'FOTO', 'HAK_KEWAJIBAN', 'PROGRAM');--> statement-breakpoint
CREATE TYPE "public"."kanal_kontak" AS ENUM('TELEPON', 'WHATSAPP', 'TATAP_MUKA', 'EMAIL', 'LAINNYA');--> statement-breakpoint
CREATE TYPE "public"."status_koreksi" AS ENUM('DIAJUKAN', 'DISETUJUI', 'DITOLAK');--> statement-breakpoint
CREATE TYPE "public"."jenis_dokumen" AS ENUM('IDENTITAS', 'LAINNYA');--> statement-breakpoint
CREATE TYPE "public"."jenis_kecocokan" AS ENUM('IDENTITAS', 'TELEPON', 'EMAIL', 'NAMA_TANGGAL_LAHIR');--> statement-breakpoint
CREATE TYPE "public"."status_duplikat" AS ENUM('PERLU_REVIEW', 'BUKAN_DUPLIKAT', 'GUNAKAN_PROFIL_LAMA');--> statement-breakpoint
CREATE TYPE "public"."pihak" AS ENUM('MEMBER', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."status_kekurangan" AS ENUM('TERBUKA', 'SELESAI', 'DIBATALKAN');--> statement-breakpoint
CREATE TYPE "public"."jenis_identitas" AS ENUM('KTP', 'PASPOR', 'KITAS', 'LAINNYA');--> statement-breakpoint
CREATE TYPE "public"."status_registrasi" AS ENUM('BELUM_LENGKAP', 'MENUNGGU_REVIEW', 'PERLU_PERBAIKAN', 'TERVERIFIKASI', 'DITOLAK');--> statement-breakpoint
CREATE TYPE "public"."hasil_review" AS ENUM('DISETUJUI', 'PERLU_PERBAIKAN', 'DITOLAK');--> statement-breakpoint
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
CREATE TABLE "preferensi_komunikasi" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"kanal_utama" text,
	"waktu_dihubungi" text,
	"bahasa" text,
	"kebutuhan_aksesibilitas" text,
	CONSTRAINT "preferensi_komunikasi_profil_uq" UNIQUE("profil_id")
);
--> statement-breakpoint
CREATE TABLE "asal_komunitas" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"komunitas_instansi" text,
	"koordinator" text,
	"keanggotaan_komunitas_lain" text,
	CONSTRAINT "asal_komunitas_profil_uq" UNIQUE("profil_id")
);
--> statement-breakpoint
CREATE TABLE "teks_persetujuan" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"jenis" "jenis_persetujuan" NOT NULL,
	"versi_teks" integer NOT NULL,
	"judul" text NOT NULL,
	"isi" text NOT NULL,
	"wajib" boolean NOT NULL,
	"berlaku_mulai" timestamp with time zone NOT NULL,
	"berlaku_sampai" timestamp with time zone,
	"draf" boolean DEFAULT false NOT NULL,
	"disahkan_oleh" uuid
);
--> statement-breakpoint
CREATE TABLE "persetujuan" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"teks_persetujuan_id" uuid NOT NULL,
	"keputusan" "keputusan_persetujuan" NOT NULL,
	"penandatangan" "penandatangan" DEFAULT 'MEMBER' NOT NULL,
	"nama_penandatangan" text,
	"metode" "metode_persetujuan" DEFAULT 'DIGITAL' NOT NULL,
	"info_perangkat" text,
	"teach_back_dikonfirmasi" boolean DEFAULT false NOT NULL,
	"teach_back_oleh" uuid,
	"diputuskan_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dicabut_pada" timestamp with time zone,
	"alasan_pencabutan" text
);
--> statement-breakpoint
CREATE TABLE "log_kontak" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"kanal" "kanal_kontak" NOT NULL,
	"hasil" text NOT NULL,
	"catatan" text,
	"kontak_terverifikasi" boolean DEFAULT false NOT NULL,
	"dilakukan_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dilakukan_oleh" uuid
);
--> statement-breakpoint
CREATE TABLE "permintaan_koreksi" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"bagian" text NOT NULL,
	"nilai_lama" jsonb,
	"nilai_diusulkan" jsonb NOT NULL,
	"alasan" text NOT NULL,
	"status" "status_koreksi" DEFAULT 'DIAJUKAN' NOT NULL,
	"ditinjau_oleh" uuid,
	"ditinjau_pada" timestamp with time zone,
	"catatan_tinjauan" text
);
--> statement-breakpoint
CREATE TABLE "dokumen_member" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"jenis" "jenis_dokumen" NOT NULL,
	"object_key" text NOT NULL,
	"nama_file" text NOT NULL,
	"tipe_mime" text NOT NULL,
	"ukuran_byte" integer NOT NULL,
	"diunggah_pada" timestamp with time zone,
	"diunggah_oleh" uuid,
	"dihapus_pada" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "kandidat_duplikat" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"profil_cocok_id" uuid NOT NULL,
	"jenis_kecocokan" "jenis_kecocokan" NOT NULL,
	"skor" real NOT NULL,
	"status" "status_duplikat" DEFAULT 'PERLU_REVIEW' NOT NULL,
	"alasan" text,
	"diputuskan_oleh" uuid,
	"diputuskan_pada" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "kontak_darurat" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"nama" text NOT NULL,
	"hubungan" text NOT NULL,
	"telepon" text NOT NULL,
	"alasan_kontak_bersama" text,
	"terverifikasi_pada" timestamp with time zone,
	"diverifikasi_oleh" uuid,
	"dihapus_pada" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "kekurangan_registrasi" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"versi_aturan" integer NOT NULL,
	"kode_syarat" text NOT NULL,
	"pihak" "pihak" NOT NULL,
	"deskripsi" text NOT NULL,
	"pic_user_id" uuid,
	"tenggat" timestamp with time zone,
	"status" "status_kekurangan" DEFAULT 'TERBUKA' NOT NULL,
	"diselesaikan_pada" timestamp with time zone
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
CREATE TABLE "idempotency_keys" (
	"key" text NOT NULL,
	"scope" text NOT NULL,
	"route" text NOT NULL,
	"request_hash" text NOT NULL,
	"status_code" integer,
	"response_body" text,
	"response_headers" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotency_keys_key_scope_route_pk" PRIMARY KEY("key","scope","route")
);
--> statement-breakpoint
CREATE TABLE "urutan_nomor_member" (
	"kode_hub" text NOT NULL,
	"periode" text NOT NULL,
	"nilai_terakhir" integer NOT NULL,
	CONSTRAINT "urutan_nomor_member_kode_hub_periode_pk" PRIMARY KEY("kode_hub","periode")
);
--> statement-breakpoint
CREATE TABLE "outbox" (
	"id" uuid PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"type" text NOT NULL,
	"aggregate_id" text NOT NULL,
	"envelope" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text
);
--> statement-breakpoint
CREATE TABLE "processed_events" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profil_member" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"user_id" uuid,
	"nomor_member" text,
	"status_registrasi" "status_registrasi" DEFAULT 'BELUM_LENGKAP' NOT NULL,
	"hub_registrasi_id" uuid,
	"nama_lengkap" text,
	"nama_panggilan" text,
	"nama_normal" text,
	"tanggal_lahir" date,
	"jenis_kelamin" "jenis_kelamin",
	"telepon" text,
	"telepon_terverifikasi_pada" timestamp with time zone,
	"telepon_diverifikasi_oleh" uuid,
	"email" text,
	"alamat" text,
	"kota" text,
	"provinsi" text,
	"kode_pos" text,
	"jenis_identitas" "jenis_identitas",
	"nomor_identitas_enc" text,
	"nomor_identitas_hmac" text,
	"nomor_identitas_akhir" text,
	"identitas_diperiksa_pada" timestamp with time zone,
	"identitas_diperiksa_oleh" uuid,
	"teach_back_pada" timestamp with time zone,
	"teach_back_oleh" uuid,
	"paket_diminati" text,
	"sumber_referral" text,
	"nama_referrer" text,
	"diajukan_pada" timestamp with time zone,
	"tenggat_review" timestamp with time zone,
	"reviewer_id" uuid,
	"putaran_review" integer DEFAULT 0 NOT NULL,
	"catatan_perbaikan" jsonb,
	"perbaikan_diminta_pada" timestamp with time zone,
	"terverifikasi_pada" timestamp with time zone,
	"diverifikasi_oleh" uuid,
	"diarsipkan_pada" timestamp with time zone,
	"alasan_arsip" text,
	"digabung_ke_profil_id" uuid
);
--> statement-breakpoint
CREATE TABLE "review_registrasi" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"profil_id" uuid NOT NULL,
	"putaran" integer NOT NULL,
	"hasil" "hasil_review",
	"catatan_per_bagian" jsonb,
	"alasan" text,
	"reviewer_id" uuid,
	"mulai_review_pada" timestamp with time zone,
	"selesai_review_pada" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "aturan_registrasi" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"versi_aturan" integer NOT NULL,
	"syarat" jsonb NOT NULL,
	"berlaku_mulai" timestamp with time zone NOT NULL,
	"draf" boolean DEFAULT false NOT NULL,
	"disahkan_oleh" uuid,
	CONSTRAINT "aturan_registrasi_versi_uq" UNIQUE("versi_aturan")
);
--> statement-breakpoint
ALTER TABLE "preferensi_komunikasi" ADD CONSTRAINT "preferensi_komunikasi_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asal_komunitas" ADD CONSTRAINT "asal_komunitas_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persetujuan" ADD CONSTRAINT "persetujuan_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persetujuan" ADD CONSTRAINT "persetujuan_teks_persetujuan_id_teks_persetujuan_id_fk" FOREIGN KEY ("teks_persetujuan_id") REFERENCES "public"."teks_persetujuan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_kontak" ADD CONSTRAINT "log_kontak_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permintaan_koreksi" ADD CONSTRAINT "permintaan_koreksi_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dokumen_member" ADD CONSTRAINT "dokumen_member_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kandidat_duplikat" ADD CONSTRAINT "kandidat_duplikat_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kandidat_duplikat" ADD CONSTRAINT "kandidat_duplikat_profil_cocok_id_profil_member_id_fk" FOREIGN KEY ("profil_cocok_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kontak_darurat" ADD CONSTRAINT "kontak_darurat_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kekurangan_registrasi" ADD CONSTRAINT "kekurangan_registrasi_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_registrasi" ADD CONSTRAINT "review_registrasi_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "log_audit_entitas_idx" ON "log_audit" USING btree ("entitas","entitas_id");--> statement-breakpoint
CREATE INDEX "log_audit_waktu_idx" ON "log_audit" USING btree ("terjadi_pada");--> statement-breakpoint
CREATE UNIQUE INDEX "teks_persetujuan_versi_uq" ON "teks_persetujuan" USING btree ("jenis","versi_teks");--> statement-breakpoint
CREATE INDEX "persetujuan_profil_idx" ON "persetujuan" USING btree ("profil_id");--> statement-breakpoint
CREATE UNIQUE INDEX "kandidat_duplikat_pasangan_uq" ON "kandidat_duplikat" USING btree ("profil_id","profil_cocok_id","jenis_kecocokan");--> statement-breakpoint
CREATE UNIQUE INDEX "kekurangan_terbuka_uq" ON "kekurangan_registrasi" USING btree ("profil_id","kode_syarat") WHERE "kekurangan_registrasi"."status" = 'TERBUKA';--> statement-breakpoint
CREATE INDEX "outbox_unpublished_idx" ON "outbox" USING btree ("seq") WHERE "outbox"."published_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "profil_member_user_uq" ON "profil_member" USING btree ("user_id") WHERE "profil_member"."user_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "profil_member_nomor_uq" ON "profil_member" USING btree ("nomor_member") WHERE "profil_member"."nomor_member" is not null;--> statement-breakpoint
CREATE INDEX "profil_member_identitas_idx" ON "profil_member" USING btree ("nomor_identitas_hmac");--> statement-breakpoint
CREATE INDEX "profil_member_telepon_idx" ON "profil_member" USING btree ("telepon");--> statement-breakpoint
CREATE INDEX "profil_member_email_idx" ON "profil_member" USING btree ("email");--> statement-breakpoint
CREATE INDEX "profil_member_nama_tgl_idx" ON "profil_member" USING btree ("tanggal_lahir");--> statement-breakpoint
CREATE INDEX "profil_member_status_idx" ON "profil_member" USING btree ("status_registrasi","hub_registrasi_id");--> statement-breakpoint
CREATE UNIQUE INDEX "review_registrasi_putaran_uq" ON "review_registrasi" USING btree ("profil_id","putaran");