ALTER TABLE "profil_member" ADD COLUMN "nik" text;--> statement-breakpoint
ALTER TABLE "profil_member" ADD COLUMN "catatan_motivasi" text;--> statement-breakpoint
CREATE UNIQUE INDEX "profil_member_nik_uq" ON "profil_member" USING btree ("nik") WHERE "profil_member"."nik" is not null;