-- Убираем у публичных клиентских ролей привилегии, которые не нужны приложению.
-- Важно: RLS не ограничивает TRUNCATE. Обычные SELECT/INSERT/UPDATE/DELETE
-- остаются под действующими RLS-политиками. Данные не изменяются.
--
-- ALTER DEFAULT PRIVILEGES для postgres/supabase_admin здесь намеренно нет:
-- роль миграции не обязана иметь право менять настройки чужих ролей.
-- Для уже существующих таблиц достаточно явного REVOKE ниже.

REVOKE TRUNCATE, TRIGGER, REFERENCES
  ON ALL TABLES IN SCHEMA public
  FROM anon, authenticated;
