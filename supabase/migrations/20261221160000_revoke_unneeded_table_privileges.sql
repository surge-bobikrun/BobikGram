-- Убираем у публичных клиентских ролей привилегии, которые не нужны приложению.
-- Важно: RLS не ограничивает TRUNCATE. Обычные SELECT/INSERT/UPDATE/DELETE
-- остаются под действующими RLS-политиками. Данные не изменяются.
--
-- Новые таблицы и последовательности также не должны автоматически открываться
-- клиентским ролям. Для будущих объектов доступ выдаётся отдельными GRANT.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;

-- В некоторых проектах postgres не является членом supabase_admin. Проверяем
-- членство и не прерываем миграцию, если управлять defaults этой роли нельзя.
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

REVOKE TRUNCATE, TRIGGER, REFERENCES
  ON ALL TABLES IN SCHEMA public
  FROM anon, authenticated;
