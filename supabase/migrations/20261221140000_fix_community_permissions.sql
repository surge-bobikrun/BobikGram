-- Исправления прав и целостности сообществ.
-- Все изменения выполняются только при запуске этого файла в SQL Editor.
-- Таблицы и существующие записи не удаляются.

-- Участник может менять только собственную настройку уведомлений через RPC.
ALTER TABLE public.community_members
  ADD COLUMN IF NOT EXISTS notifications_muted_until timestamptz;

CREATE OR REPLACE FUNCTION public.set_community_notification_mute(
  p_community_id uuid,
  p_muted_until timestamptz
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT private.is_google_oauth_session() THEN
    RAISE EXCEPTION 'Требуется вход через Google' USING ERRCODE = '42501';
  END IF;

  IF p_muted_until IS NOT NULL
     AND (p_muted_until <= now() OR p_muted_until > now() + interval '10 years') THEN
    RAISE EXCEPTION 'Некорректный срок отключения уведомлений' USING ERRCODE = '22023';
  END IF;

  UPDATE public.community_members
     SET notifications_muted_until = p_muted_until
   WHERE community_id = p_community_id
     AND user_id = v_uid
     AND banned IS NOT TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Участие в сообществе не найдено' USING ERRCODE = '42501';
  END IF;

  RETURN p_muted_until;
END;
$$;

REVOKE ALL ON FUNCTION public.set_community_notification_mute(uuid,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_community_notification_mute(uuid,timestamptz) TO authenticated;

-- Автор опроса или администратор может закрыть опрос; повторно открыть нельзя.
CREATE OR REPLACE FUNCTION public.close_community_poll(p_poll uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_community uuid;
  v_creator uuid;
  v_closed_at timestamptz;
BEGIN
  IF v_uid IS NULL OR NOT private.is_google_oauth_session() THEN
    RAISE EXCEPTION 'Требуется вход через Google' USING ERRCODE = '42501';
  END IF;

  SELECT community_id, created_by, closes_at
    INTO v_community, v_creator, v_closed_at
    FROM public.community_polls
   WHERE id = p_poll
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Опрос не найден' USING ERRCODE = 'P0002';
  END IF;

  IF v_creator IS DISTINCT FROM v_uid
     AND NOT public.is_community_admin(v_community) THEN
    RAISE EXCEPTION 'Закрыть опрос может его автор или администратор' USING ERRCODE = '42501';
  END IF;

  IF v_closed_at IS NULL OR v_closed_at > now() THEN
    UPDATE public.community_polls
       SET closes_at = now()
     WHERE id = p_poll
     RETURNING closes_at INTO v_closed_at;
  END IF;

  RETURN v_closed_at;
END;
$$;

REVOKE ALL ON FUNCTION public.close_community_poll(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_community_poll(uuid) TO authenticated;

-- Публичные каналы должны показывать комментарии всем вошедшим пользователям.
-- Restrictive-политика community_comments_history_visibility по-прежнему
-- скрывает историю, если для сообщества включён режим hidden.
DROP POLICY IF EXISTS community_comments_read ON public.community_comments;
CREATE POLICY community_comments_read ON public.community_comments
  FOR SELECT TO authenticated
  USING (
    public.is_community_member(community_id)
    OR EXISTS (
      SELECT 1
        FROM public.communities c
       WHERE c.id = community_comments.community_id
         AND c.is_public = true
         AND c.kind = 'channel'
    )
  );

-- Модераторский мут блокирует публикации, но не влияет на настройки уведомлений.
DROP POLICY IF EXISTS community_comments_add ON public.community_comments;
CREATE POLICY community_comments_add ON public.community_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    sender = auth.uid()
    AND public.is_community_member(community_id)
    AND EXISTS (
      SELECT 1 FROM public.communities c
       WHERE c.id = community_comments.community_id
         AND c.kind = 'channel'
         AND c.comments_enabled
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.community_members cm
       WHERE cm.community_id = community_comments.community_id
         AND cm.user_id = auth.uid()
         AND cm.muted_until > now()
    )
    AND (
      reply_to IS NULL
      OR EXISTS (
        SELECT 1 FROM public.community_comments parent
         WHERE parent.id = community_comments.reply_to
           AND parent.community_id = community_comments.community_id
           AND parent.post_id = community_comments.post_id
      )
    )
  );

DROP POLICY IF EXISTS community_polls_create ON public.community_polls;
CREATE POLICY community_polls_create ON public.community_polls
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND public.is_community_member(community_id)
    AND (
      EXISTS (
        SELECT 1 FROM public.communities c
         WHERE c.id = community_polls.community_id
           AND c.kind = 'group'
      )
      OR public.is_community_admin(community_id)
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.community_members cm
       WHERE cm.community_id = community_polls.community_id
         AND cm.user_id = auth.uid()
         AND cm.muted_until > now()
    )
  );

DROP POLICY IF EXISTS community_poll_options_add ON public.community_poll_options;
CREATE POLICY community_poll_options_add ON public.community_poll_options
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
        FROM public.community_polls p
        JOIN public.community_members cm
          ON cm.community_id = p.community_id
         AND cm.user_id = auth.uid()
       WHERE p.id = community_poll_options.poll_id
         AND p.created_by = auth.uid()
         AND cm.banned IS NOT TRUE
         AND (cm.muted_until IS NULL OR cm.muted_until <= now())
    )
  );

-- Запрещаем менять автора и привязку комментария даже администраторам.
-- Текст и реакции менять можно; удаление регулируется отдельной RLS-политикой.
CREATE OR REPLACE FUNCTION private.guard_community_comment_identity_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.sender IS DISTINCT FROM OLD.sender
     OR NEW.community_id IS DISTINCT FROM OLD.community_id
     OR NEW.post_id IS DISTINCT FROM OLD.post_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.kind IS DISTINCT FROM OLD.kind
     OR NEW.file_url IS DISTINCT FROM OLD.file_url
     OR NEW.file_path IS DISTINCT FROM OLD.file_path
     OR NEW.file_name IS DISTINCT FROM OLD.file_name
     OR NEW.file_mime IS DISTINCT FROM OLD.file_mime
     OR NEW.file_size IS DISTINCT FROM OLD.file_size
     OR NEW.reply_to IS DISTINCT FROM OLD.reply_to THEN
    RAISE EXCEPTION 'Нельзя менять автора, публикацию или вложение комментария'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS community_comments_protect_identity ON public.community_comments;
CREATE TRIGGER community_comments_protect_identity
  BEFORE UPDATE ON public.community_comments
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_community_comment_identity_update();

-- Вложение без подписи — допустимый комментарий.
ALTER TABLE public.community_comments
  DROP CONSTRAINT IF EXISTS community_comments_body_check;

ALTER TABLE public.community_comments
  ADD CONSTRAINT community_comments_body_check
  CHECK (
    (length(body) >= 1 OR file_url IS NOT NULL)
    AND length(body) <= 10000
  );
