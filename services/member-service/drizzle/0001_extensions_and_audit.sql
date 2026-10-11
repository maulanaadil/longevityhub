-- Trigram similarity for name + date-of-birth duplicate detection (M2.2).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "profil_member_nama_trgm_idx" ON "profil_member" USING gin ("nama_normal" gin_trgm_ops);
--> statement-breakpoint
-- X-R03: log_audit is append-only.
CREATE OR REPLACE FUNCTION log_audit_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'log_audit is append-only';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER log_audit_no_update_delete
  BEFORE UPDATE OR DELETE ON "log_audit"
  FOR EACH ROW EXECUTE FUNCTION log_audit_append_only();
--> statement-breakpoint
-- Consent decisions are append-only too: only withdrawal/teach-back fields may change.
CREATE OR REPLACE FUNCTION persetujuan_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'persetujuan is append-only';
  END IF;
  IF NEW.keputusan IS DISTINCT FROM OLD.keputusan
     OR NEW.teks_persetujuan_id IS DISTINCT FROM OLD.teks_persetujuan_id
     OR NEW.profil_id IS DISTINCT FROM OLD.profil_id
     OR NEW.diputuskan_pada IS DISTINCT FROM OLD.diputuskan_pada THEN
    RAISE EXCEPTION 'persetujuan decisions cannot be changed; record a new decision';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER persetujuan_append_only
  BEFORE UPDATE OR DELETE ON "persetujuan"
  FOR EACH ROW EXECUTE FUNCTION persetujuan_guard();
