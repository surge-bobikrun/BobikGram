-- Передаём обновления настроек пользователя на его другие устройства через Realtime.
-- RLS user_settings уже ограничивает чтение и запись владельцем строки.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime'
       AND schemaname = 'public'
       AND tablename = 'user_settings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_settings;
  END IF;
END;
$$;
