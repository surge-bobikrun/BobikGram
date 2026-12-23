-- Tighten privileges inherited by future public-schema objects.
-- Existing rows and policies are not changed by this migration.

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;

-- Postgres may not be a member of supabase_admin on hosted projects. Avoid
-- failing the entire migration; record a warning for the manual follow-up.
DO $block$
BEGIN
  IF pg_has_role(current_user, 'supabase_admin', 'MEMBER') THEN
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated';
  ELSE
    RAISE WARNING 'Cannot alter supabase_admin default privileges: current role is not a member';
  END IF;
END
$block$;
