CREATE TYPE "public"."status_transaksi_midtrans" AS ENUM('MENUNGGU', 'BERHASIL', 'GAGAL');--> statement-breakpoint
CREATE TYPE "public"."metode_pembayaran" AS ENUM('TRANSFER_MANUAL', 'MIDTRANS');--> statement-breakpoint
CREATE TABLE "transaksi_midtrans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tagihan_id" uuid NOT NULL,
	"order_id" text NOT NULL,
	"nominal" integer NOT NULL,
	"status" "status_transaksi_midtrans" DEFAULT 'MENUNGGU' NOT NULL,
	"snap_token" text,
	"redirect_url" text,
	"kedaluwarsa_pada" timestamp with time zone NOT NULL,
	"jenis_pembayaran" text,
	"midtrans_transaction_id" text,
	"status_midtrans" text,
	"status_terakhir_pada" timestamp with time zone,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tagihan" ADD COLUMN "metode_pembayaran" "metode_pembayaran";--> statement-breakpoint
ALTER TABLE "transaksi_midtrans" ADD CONSTRAINT "transaksi_midtrans_tagihan_id_tagihan_id_fk" FOREIGN KEY ("tagihan_id") REFERENCES "public"."tagihan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "transaksi_midtrans_order_uq" ON "transaksi_midtrans" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "transaksi_midtrans_tagihan_idx" ON "transaksi_midtrans" USING btree ("tagihan_id","status");--> statement-breakpoint
UPDATE "tagihan" SET "metode_pembayaran" = 'TRANSFER_MANUAL' WHERE "status" = 'LUNAS';
