CREATE TYPE "public"."status_akun" AS ENUM('DIUNDANG', 'AKTIF', 'TERKUNCI', 'NONAKTIF');--> statement-breakpoint
CREATE TYPE "public"."status_hub" AS ENUM('AKTIF', 'NONAKTIF');--> statement-breakpoint
CREATE TYPE "public"."peran" AS ENUM('SUPER_ADMIN_IT', 'HUB_LEAD', 'ADMIN_CRM', 'DOKTER', 'HEALTH_COACH', 'FINANCE', 'MEMBER');--> statement-breakpoint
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
CREATE TABLE "hub" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"kode" text NOT NULL,
	"nama" text NOT NULL,
	"alamat" text,
	"kota" text,
	"zona_waktu" text DEFAULT 'Asia/Jakarta' NOT NULL,
	"status" "status_hub" DEFAULT 'AKTIF' NOT NULL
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
CREATE TABLE "undangan" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"user_id" uuid NOT NULL,
	"peran" "peran" NOT NULL,
	"hub_id" uuid,
	"token_hash" text NOT NULL,
	"kedaluwarsa_pada" timestamp with time zone NOT NULL,
	"diterima_pada" timestamp with time zone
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
CREATE TABLE "reset_kata_sandi" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"kedaluwarsa_pada" timestamp with time zone NOT NULL,
	"dipakai_pada" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "processed_events" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "penugasan_peran" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"user_id" uuid NOT NULL,
	"peran" "peran" NOT NULL,
	"hub_id" uuid,
	"berlaku_mulai" timestamp with time zone DEFAULT now() NOT NULL,
	"berlaku_sampai" timestamp with time zone,
	"ditugaskan_oleh" uuid,
	"dicabut_pada" timestamp with time zone,
	"alasan_pencabutan" text
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"token_version" integer NOT NULL,
	"mfa" boolean NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"rotated_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "signing_keys" (
	"kid" text PRIMARY KEY NOT NULL,
	"private_jwk" jsonb NOT NULL,
	"public_jwk" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pengguna" (
	"id" uuid PRIMARY KEY NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dibuat_oleh" uuid,
	"diperbarui_oleh" uuid,
	"versi" integer DEFAULT 1 NOT NULL,
	"telepon" text,
	"email" text,
	"hash_kata_sandi" text,
	"status_akun" "status_akun" NOT NULL,
	"versi_token" integer DEFAULT 1 NOT NULL,
	"profil_member_id" uuid,
	"mfa_aktif" boolean DEFAULT false NOT NULL,
	"rahasia_totp_enc" text,
	"gagal_masuk" integer DEFAULT 0 NOT NULL,
	"terkunci_sampai" timestamp with time zone,
	"terakhir_masuk_pada" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "undangan" ADD CONSTRAINT "undangan_user_id_pengguna_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."pengguna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reset_kata_sandi" ADD CONSTRAINT "reset_kata_sandi_user_id_pengguna_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."pengguna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "penugasan_peran" ADD CONSTRAINT "penugasan_peran_user_id_pengguna_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."pengguna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "penugasan_peran" ADD CONSTRAINT "penugasan_peran_hub_id_hub_id_fk" FOREIGN KEY ("hub_id") REFERENCES "public"."hub"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_pengguna_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."pengguna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "log_audit_entitas_idx" ON "log_audit" USING btree ("entitas","entitas_id");--> statement-breakpoint
CREATE INDEX "log_audit_waktu_idx" ON "log_audit" USING btree ("terjadi_pada");--> statement-breakpoint
CREATE UNIQUE INDEX "hub_kode_uq" ON "hub" USING btree ("kode");--> statement-breakpoint
CREATE UNIQUE INDEX "undangan_token_uq" ON "undangan" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "outbox_unpublished_idx" ON "outbox" USING btree ("seq") WHERE "outbox"."published_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "reset_kata_sandi_token_uq" ON "reset_kata_sandi" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "penugasan_peran_aktif_uq" ON "penugasan_peran" USING btree ("user_id","peran",coalesce("hub_id", '00000000-0000-0000-0000-000000000000'::uuid)) WHERE "penugasan_peran"."dicabut_pada" is null;--> statement-breakpoint
CREATE INDEX "penugasan_peran_hub_idx" ON "penugasan_peran" USING btree ("hub_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_token_uq" ON "sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pengguna_telepon_uq" ON "pengguna" USING btree ("telepon") WHERE "pengguna"."telepon" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "pengguna_email_uq" ON "pengguna" USING btree ("email") WHERE "pengguna"."email" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "pengguna_profil_member_uq" ON "pengguna" USING btree ("profil_member_id") WHERE "pengguna"."profil_member_id" is not null;