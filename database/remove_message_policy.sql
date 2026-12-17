-- ============================================================
-- BobikGram 3.0 — удаление «политики сообщений» и антиспама
-- ============================================================
-- Запусти ОДИН раз в Supabase SQL Editor (проект kjcmgughjqpurumljpbu).
-- Скрипт идемпотентен: повторный запуск ничего не сломает.
-- Removes BobikGram-specific message/reaction restrictions and owner history.
-- Normal row-level access rules for authenticated users are kept intact.

-- 1) Remove only message-policy and message-history triggers.
--    Keep normal triggers such as messages_queue_deleted_media.
do $$
declare r record;
begin
  for r in
    select t.tgname
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    where t.tgrelid = 'public.messages'::regclass
      and not t.tgisinternal
      and (t.tgname ~* '(antispam|message[_-]?policy|reaction[_-]?policy|message[_-]?history)'
        or p.proname ~* '(antispam|message[_-]?policy|reaction[_-]?policy|message[_-]?history)')
  loop
    execute format('drop trigger if exists %I on public.messages', r.tgname);
  end loop;
end $$;

-- 2) Remove custom RLS policies by their explicit message/reaction policy names.
--    Keep ordinary select/insert/update policies that enforce account access.
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and policyname ~* '(antispam|message[_-]?policy|reaction[_-]?policy|allowed[_-]?reactions?)'
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- 3) Remove the owner-only message-history RPC.
do $$
declare r record;
begin
  for r in
    select oid::regprocedure as sig from pg_proc
    where proname in (
      'get_owner_message_history'
    )
  loop
    execute format('drop function if exists %s', r.sig);
  end loop;
exception when others then
  raise notice 'function cleanup partially skipped: %', sqlerrm;
end $$;

-- 4) Keep the storage cleanup queue required by the media cleanup worker.

-- 5) Remove the owner-only history policy and table when they exist.
do $$
begin
  if to_regclass('public.message_history') is not null then
    execute 'drop policy if exists message_history_owner_read on public.message_history';
    execute 'drop table public.message_history';
  end if;
end $$;

-- 6) Реакции больше не ограничиваются интерфейсом. Колонки
--    communities.allowed_reactions и communities.reactions_enabled оставлены
--    в схеме для совместимости, но новый фронтенд их не использует;
--    настройки реакций и фильтрация по ним удалены.
--    Если хочешь убрать колонки из базы — раскомментируй две строки ниже
--    (перед этим убедись, что в триггерах/RPC нет ссылок на них):
-- alter table public.communities drop column if exists allowed_reactions;
-- alter table public.communities drop column if exists reactions_enabled;

-- 7) Keep the scheduled media cleanup worker enabled.

-- Важно: REPLICA IDENTITY FULL на public.messages сохранён —
-- он нужен realtime-подписке на события DELETE и к политике не относится.
