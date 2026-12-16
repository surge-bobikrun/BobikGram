-- ============================================================
-- BobikGram 3.0 — удаление «политики сообщений» и антиспама
-- ============================================================
-- Запусти ОДИН раз в Supabase SQL Editor (проект kjcmgughjqpurumljpbu).
-- Скрипт идемпотентен: повторный запуск ничего не сломает.
-- Смысл: сообщения и реакции больше не ограничиваются никакими
-- политиками/триггерами — сообщения отправляются напрямую.

-- 1) Убираем ВСЕ пользовательские триггеры на таблице сообщений
--    (очередь удаления медиа, журнал message_history и прочий антиспам).
do $$
declare r record;
begin
  for r in
    select tgname from pg_trigger
    where tgrelid = 'public.messages'::regclass and not tgisinternal
  loop
    execute format('drop trigger if exists %I on public.messages', r.tgname);
  end loop;
end $$;

-- 2) Удаляем все функции антиспама и owner-истории (в любой схеме).
do $$
declare r record;
begin
  for r in
    select oid::regprocedure as sig from pg_proc
    where proname in (
      'queue_deleted_message_media',
      'validate_antispam_worker_token',
      'claim_antispam_storage_deletions',
      'clear_antispam_storage_deletions',
      'get_owner_message_history'
    )
  loop
    execute format('drop function if exists %s', r.sig);
  end loop;
exception when others then
  raise notice 'function cleanup partially skipped: %', sqlerrm;
end $$;

-- 3) Удаляем таблицу-очередь удаления медиа (антиспам storage cleanup).
drop table if exists private.antispam_storage_deletions;

-- 4) Удаляем журнал «политики сообщений» (история правок с owner-доступом).
drop policy if exists message_history_owner_read on public.message_history;
drop table if exists public.message_history;

-- 5) Реакции: политики больше нет. Колонки communities.allowed_reactions и
--    communities.reactions_enabled оставлены в схеме для совместимости,
    но новый фронтенд их НЕ использует — все реакции разрешены везде.
--    Если хочешь убрать колонки из базы — раскомментируй две строки ниже
--    (перед этим убедись, что в триггерах/RPC нет ссылок на них):
-- alter table public.communities drop column if exists allowed_reactions;
-- alter table public.communities drop column if exists reactions_enabled;

-- 6) Если антиспам-очистка была повешена на pg_cron — сними задания.
--    (Проверь их наличие: select * from cron.job;)
-- select cron.unschedule('antispam-storage-cleanup');  -- если такое задание есть

-- Важно: REPLICA IDENTITY FULL на public.messages сохранён —
-- он нужен realtime-подписке на события DELETE и к политике не относится.
