-- X-R03: log_audit is append-only. Updates and deletes are rejected at the database level.
CREATE OR REPLACE FUNCTION log_audit_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'log_audit is append-only';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER log_audit_no_update_delete
  BEFORE UPDATE OR DELETE ON "log_audit"
  FOR EACH ROW EXECUTE FUNCTION log_audit_append_only();
