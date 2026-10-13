-- Acknowledgements and consents are evidence (SOP Registrasi indikator mutu); a new decision is a new row.
CREATE OR REPLACE FUNCTION persetujuan_member_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'persetujuan_member is append-only';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER persetujuan_member_no_update_delete
  BEFORE UPDATE OR DELETE ON "persetujuan_member"
  FOR EACH ROW EXECUTE FUNCTION persetujuan_member_append_only();
