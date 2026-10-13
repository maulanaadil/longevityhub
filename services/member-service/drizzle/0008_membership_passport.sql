CREATE TYPE "public"."preferensi_komunikasi" AS ENUM('WHATSAPP', 'TELEPON', 'EMAIL');--> statement-breakpoint
CREATE TABLE "periode_membership" (
	"id" uuid PRIMARY KEY NOT NULL,
	"profil_id" uuid NOT NULL,
	"hub_id" uuid NOT NULL,
	"tagihan_id" uuid NOT NULL,
	"paket_id" uuid NOT NULL,
	"nama_paket" text NOT NULL,
	"periode" "periode_tagihan" NOT NULL,
	"mulai" date NOT NULL,
	"berakhir" date NOT NULL,
	"coach_user_id" uuid,
	"coach_nama" text,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paspor_sehat" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nomor_paspor" text NOT NULL,
	"profil_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"diterbitkan_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profil_member" ADD COLUMN "alamat" text;--> statement-breakpoint
ALTER TABLE "profil_member" ADD COLUMN "preferensi_komunikasi" "preferensi_komunikasi";--> statement-breakpoint
ALTER TABLE "profil_member" ADD COLUMN "kontak_darurat_nama" text;--> statement-breakpoint
ALTER TABLE "profil_member" ADD COLUMN "kontak_darurat_hubungan" text;--> statement-breakpoint
ALTER TABLE "profil_member" ADD COLUMN "kontak_darurat_telepon" text;--> statement-breakpoint
ALTER TABLE "periode_membership" ADD CONSTRAINT "periode_membership_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periode_membership" ADD CONSTRAINT "periode_membership_tagihan_id_tagihan_id_fk" FOREIGN KEY ("tagihan_id") REFERENCES "public"."tagihan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paspor_sehat" ADD CONSTRAINT "paspor_sehat_profil_id_profil_member_id_fk" FOREIGN KEY ("profil_id") REFERENCES "public"."profil_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paspor_sehat" ADD CONSTRAINT "paspor_sehat_membership_id_periode_membership_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."periode_membership"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "periode_membership_tagihan_uq" ON "periode_membership" USING btree ("tagihan_id");--> statement-breakpoint
CREATE INDEX "periode_membership_profil_idx" ON "periode_membership" USING btree ("profil_id","mulai");--> statement-breakpoint
CREATE UNIQUE INDEX "paspor_sehat_nomor_uq" ON "paspor_sehat" USING btree ("nomor_paspor");--> statement-breakpoint
CREATE UNIQUE INDEX "paspor_sehat_membership_uq" ON "paspor_sehat" USING btree ("membership_id");