-- Закрываем прямое создание личных чатов и участников через Data API.
-- Личные диалоги создаются только через проверенную SECURITY DEFINER RPC:
-- public.start_direct_chat(uuid). Она проверяет auth.uid(), Google-сессию,
-- блокировки, существование публичного профиля и уникальную пару пользователей.
--
-- Создание сообществ также проходит через public.create_community(...),
-- которая атомарно создаёт сообщество и назначает владельца.
-- Эти изменения затрагивают только политики доступа; данные и таблицы не удаляются.

DROP POLICY IF EXISTS conversations_insert ON public.conversations;
DROP POLICY IF EXISTS members_insert ON public.conversation_members;
DROP POLICY IF EXISTS conversations_update ON public.conversations;
DROP POLICY IF EXISTS communities_create ON public.communities;
