-- ============================================================
-- 20261204000400  sequence privileges
-- ------------------------------------------------------------
-- certificates.certificate_number defaults to
-- nextval('certificate_number_seq'). Inserting a row therefore
-- needs USAGE on that sequence. Without this grant every
-- certificate insert fails with:
--   ERROR: permission denied for sequence certificate_number_seq
-- Found by the test suite in tests/rls_and_flow.sql.
-- ============================================================

grant usage, select on sequence public.certificate_number_seq to authenticated;
