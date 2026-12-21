-- Убираем у публичных клиентских ролей привилегии, которые не нужны приложению.
-- Важно: RLS не ограничивает TRUNCATE. Обычные SELECT/INSERT/UPDATE/DELETE
-- остаются под действующими RLS-политиками. Данные не изменяются.

REVOKE TRUNCATE, TRIGGER, REFERENCES
  ON ALL TABLES IN SCHEMA public
  FROM anon, authenticated;

-- Не выдавать эти привилегии новым таблицам, создаваемым штатными владельцами схемы.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLES FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLES FROM anon, authenticated;
