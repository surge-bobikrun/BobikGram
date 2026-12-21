-- Применяем настройки реакций сообщества на сервере, а не только в интерфейсе.
-- Прямой вызов RPC не сможет обойти выключенные реакции или список разрешённых эмодзи.

CREATE OR REPLACE FUNCTION public.toggle_message_reaction(
  p_message_id bigint,
  p_emoji text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_message public.messages%ROWTYPE;
  v_reactions jsonb;
  v_users jsonb;
  v_reactions_enabled boolean;
  v_allowed_reactions text[];
BEGIN
  IF v_uid IS NULL OR NOT private.is_google_oauth_session() THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_emoji IS NULL OR NOT (p_emoji = ANY (ARRAY[
    '❤️','👍','🔥','😂','😢','🤮','💩','😡',
    '🥰','😍','😘','👏','🎉','✨','💯','🤔','😎','🥳','😭','😱','🤬','👎','🙏','🐶','🐱','💀','🤡','🫡','😮'
  ]::text[])) THEN
    RAISE EXCEPTION 'Reaction is not allowed' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_message
    FROM public.messages
   WHERE id = p_message_id
   FOR UPDATE;

  IF NOT FOUND OR v_message.deleted THEN
    RAISE EXCEPTION 'Message not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_message.conversation_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.conversation_members
       WHERE conversation_id = v_message.conversation_id
         AND user_id = v_uid
    ) THEN
      RAISE EXCEPTION 'Not a conversation member' USING ERRCODE = '42501';
    END IF;
  ELSIF v_message.community_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.community_members
       WHERE community_id = v_message.community_id
         AND user_id = v_uid
         AND banned = true
    ) OR (
      NOT public.is_community_member(v_message.community_id)
      AND NOT EXISTS (
        SELECT 1 FROM public.communities
         WHERE id = v_message.community_id AND is_public = true
      )
    ) THEN
      RAISE EXCEPTION 'Not allowed to react in this community' USING ERRCODE = '42501';
    END IF;

    SELECT reactions_enabled, allowed_reactions
      INTO v_reactions_enabled, v_allowed_reactions
      FROM public.communities
     WHERE id = v_message.community_id;

    IF NOT FOUND OR NOT v_reactions_enabled
       OR NOT (p_emoji = ANY (coalesce(v_allowed_reactions, ARRAY[]::text[]))) THEN
      RAISE EXCEPTION 'Эта реакция отключена в сообществе' USING ERRCODE = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'Message has no conversation' USING ERRCODE = '22023';
  END IF;

  v_reactions := COALESCE(v_message.reactions, '{}'::jsonb);
  v_users := COALESCE(v_reactions -> p_emoji, '[]'::jsonb);
  IF jsonb_typeof(v_users) <> 'array' THEN
    v_users := '[]'::jsonb;
  END IF;

  IF v_users ? v_uid::text THEN
    v_users := v_users - v_uid::text;
  ELSE
    v_users := v_users || jsonb_build_array(v_uid::text);
  END IF;

  IF jsonb_array_length(v_users) = 0 THEN
    v_reactions := v_reactions - p_emoji;
  ELSE
    v_reactions := jsonb_set(v_reactions, ARRAY[p_emoji], v_users, true);
  END IF;

  UPDATE public.messages SET reactions = v_reactions WHERE id = p_message_id;
  RETURN v_reactions;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_message_reaction(bigint,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_message_reaction(bigint,text) TO authenticated;

CREATE OR REPLACE FUNCTION private.toggle_community_comment_reaction(
  p_comment_id bigint,
  p_emoji text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_community_id uuid;
  v_reactions jsonb;
  v_ids jsonb;
  v_reactions_enabled boolean;
  v_allowed_reactions text[];
BEGIN
  IF v_user_id IS NULL OR NOT private.is_google_oauth_session() THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_emoji IS NULL OR NOT (p_emoji = ANY (ARRAY[
    '❤️','👍','🔥','😂','😢','🤮','💩','😡',
    '🥰','😍','😘','👏','🎉','✨','💯','🤔','😎','🥳','😭','😱','🤬','👎','🙏','🐶','🐱','💀','🤡','🫡','😮'
  ]::text[])) THEN
    RAISE EXCEPTION 'Reaction is not supported' USING ERRCODE = '22023';
  END IF;

  SELECT c.community_id, coalesce(c.reactions, '{}'::jsonb)
    INTO v_community_id, v_reactions
    FROM public.community_comments AS c
   WHERE c.id = p_comment_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Comment is unavailable' USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.community_members AS cm
     WHERE cm.community_id = v_community_id
       AND cm.user_id = v_user_id
       AND cm.banned IS NOT TRUE
  ) THEN
    RAISE EXCEPTION 'Community membership required' USING ERRCODE = '42501';
  END IF;

  SELECT reactions_enabled, allowed_reactions
    INTO v_reactions_enabled, v_allowed_reactions
    FROM public.communities
   WHERE id = v_community_id;

  IF NOT FOUND OR NOT v_reactions_enabled
     OR NOT (p_emoji = ANY (coalesce(v_allowed_reactions, ARRAY[]::text[]))) THEN
    RAISE EXCEPTION 'Эта реакция отключена в сообществе' USING ERRCODE = '42501';
  END IF;

  v_ids := coalesce(v_reactions -> p_emoji, '[]'::jsonb);
  IF jsonb_typeof(v_ids) <> 'array' THEN
    v_ids := '[]'::jsonb;
  END IF;

  IF v_ids ? v_user_id::text THEN
    SELECT coalesce(jsonb_agg(item.value ORDER BY item.ordinality), '[]'::jsonb)
      INTO v_ids
      FROM jsonb_array_elements_text(v_ids) WITH ORDINALITY AS item(value, ordinality)
     WHERE item.value <> v_user_id::text;
  ELSE
    v_ids := v_ids || to_jsonb(v_user_id::text);
  END IF;

  IF jsonb_array_length(v_ids) = 0 THEN
    v_reactions := v_reactions - p_emoji;
  ELSE
    v_reactions := jsonb_set(v_reactions, ARRAY[p_emoji], v_ids, true);
  END IF;

  UPDATE public.community_comments SET reactions = v_reactions WHERE id = p_comment_id;
  RETURN v_reactions;
END;
$$;

REVOKE ALL ON FUNCTION private.toggle_community_comment_reaction(bigint,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.toggle_community_comment_reaction(bigint,text) TO authenticated;
