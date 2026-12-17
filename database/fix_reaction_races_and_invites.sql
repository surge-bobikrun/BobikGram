-- Serialize JSON-backed votes and reactions on their owning row so concurrent
-- clicks do not overwrite another user's update.
CREATE OR REPLACE FUNCTION public.toggle_message_reaction(p_message_id bigint, p_emoji text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_message public.messages%ROWTYPE;
  v_reactions jsonb;
  v_users jsonb;
BEGIN
  IF v_uid IS NULL OR NOT private.is_google_oauth_session() THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_emoji IS NULL OR NOT (p_emoji = ANY (ARRAY[
    '❤️','👍','🔥','😂','😢','🤮','💩','😡',
    '🥰','😍','😘','👏','🎉','✨','💯','🤔','😎','🥳','😭','😱','🤬','👎','🙏','🐶','🐱','💀','🤡','🫡'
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
      WHERE conversation_id = v_message.conversation_id AND user_id = v_uid
    ) THEN
      RAISE EXCEPTION 'Not a conversation member' USING ERRCODE = '42501';
    END IF;
  ELSIF v_message.community_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.community_members
      WHERE community_id = v_message.community_id AND user_id = v_uid AND banned = true
    ) OR (
      NOT public.is_community_member(v_message.community_id)
      AND NOT EXISTS (
        SELECT 1 FROM public.communities
        WHERE id = v_message.community_id AND is_public = true
      )
    ) THEN
      RAISE EXCEPTION 'Not allowed to react in this community' USING ERRCODE = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'Message has no conversation' USING ERRCODE = '22023';
  END IF;

  v_reactions := COALESCE(v_message.reactions, '{}'::jsonb);
  v_users := COALESCE(v_reactions -> p_emoji, '[]'::jsonb);
  IF jsonb_typeof(v_users) <> 'array' THEN v_users := '[]'::jsonb; END IF;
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
$function$;

CREATE OR REPLACE FUNCTION public.vote_direct_poll(p_message_id bigint, p_option integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_message public.messages%ROWTYPE;
  v_poll jsonb;
  v_votes jsonb;
  v_key text;
  v_item integer;
  v_users jsonb;
BEGIN
  IF v_uid IS NULL OR NOT private.is_google_oauth_session() THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_message
  FROM public.messages
  WHERE id = p_message_id
  FOR UPDATE;
  IF NOT FOUND OR v_message.kind <> 'poll' OR v_message.deleted THEN
    RAISE EXCEPTION 'Poll not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_message.conversation_id IS NULL OR v_message.community_id IS NOT NULL
     OR NOT EXISTS (
       SELECT 1 FROM public.conversation_members
       WHERE conversation_id = v_message.conversation_id AND user_id = v_uid
     ) THEN
    RAISE EXCEPTION 'Not a conversation member' USING ERRCODE = '42501';
  END IF;

  BEGIN
    v_poll := v_message.body::jsonb;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'Invalid poll data' USING ERRCODE = '22023';
  END;

  IF jsonb_typeof(v_poll -> 'options') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid poll options' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(v_poll -> 'options') = 0
     OR p_option < 0
     OR p_option >= jsonb_array_length(v_poll -> 'options') THEN
    RAISE EXCEPTION 'Invalid poll option' USING ERRCODE = '22023';
  END IF;
  IF COALESCE((v_poll ->> 'closed')::boolean, false) THEN
    RAISE EXCEPTION 'Poll is closed' USING ERRCODE = '42501';
  END IF;

  v_votes := COALESCE(v_message.reactions, '{}'::jsonb);
  v_key := 'opt' || p_option;
  IF COALESCE((v_poll ->> 'multiple')::boolean, false) = false THEN
    FOR v_item IN 0..jsonb_array_length(v_poll -> 'options') - 1 LOOP
      IF v_item <> p_option THEN
        v_users := COALESCE(v_votes -> ('opt' || v_item), '[]'::jsonb);
        IF jsonb_typeof(v_users) <> 'array' THEN v_users := '[]'::jsonb; END IF;
        v_votes := jsonb_set(v_votes, ARRAY['opt' || v_item], v_users - v_uid::text, true);
      END IF;
    END LOOP;
  END IF;

  v_users := COALESCE(v_votes -> v_key, '[]'::jsonb);
  IF jsonb_typeof(v_users) <> 'array' THEN v_users := '[]'::jsonb; END IF;
  IF v_users ? v_uid::text THEN
    v_users := v_users - v_uid::text;
  ELSE
    v_users := v_users || jsonb_build_array(v_uid::text);
  END IF;
  v_votes := jsonb_set(v_votes, ARRAY[v_key], v_users, true);
  UPDATE public.messages SET reactions = v_votes WHERE id = p_message_id;
  RETURN v_votes;
END;
$function$;

-- Lock the poll while enforcing one choice per user. Concurrent selections
-- for separate options must not both pass the delete-then-insert sequence.
CREATE OR REPLACE FUNCTION public.cast_community_vote(p_poll uuid, p_option uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_multiple boolean;
  v_community uuid;
BEGIN
  IF NOT private.is_google_oauth_session() THEN
    RAISE EXCEPTION 'Google sign-in required' USING ERRCODE = '42501';
  END IF;
  SELECT multiple_answers, community_id INTO v_multiple, v_community
  FROM public.community_polls
  WHERE id = p_poll AND (closes_at IS NULL OR closes_at > now())
  FOR UPDATE;
  IF v_community IS NULL THEN RAISE EXCEPTION 'poll is closed or missing'; END IF;
  IF NOT public.is_community_member(v_community) THEN RAISE EXCEPTION 'join the community to vote'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.community_poll_options WHERE id = p_option AND poll_id = p_poll) THEN
    RAISE EXCEPTION 'invalid poll option';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.community_poll_votes
    WHERE poll_id = p_poll AND option_id = p_option AND user_id = auth.uid()
  ) THEN
    DELETE FROM public.community_poll_votes
    WHERE poll_id = p_poll AND option_id = p_option AND user_id = auth.uid();
    RETURN;
  END IF;
  IF NOT v_multiple THEN
    DELETE FROM public.community_poll_votes WHERE poll_id = p_poll AND user_id = auth.uid();
  END IF;
  INSERT INTO public.community_poll_votes(poll_id, option_id, user_id)
  VALUES (p_poll, p_option, auth.uid())
  ON CONFLICT DO NOTHING;
END;
$function$;

-- A repeat call by an existing member should not consume a one-time invite.
CREATE OR REPLACE FUNCTION public.join_community_invite(p_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_id uuid;
  v_joined_user uuid;
BEGIN
  IF NOT private.is_google_oauth_session() THEN
    RAISE EXCEPTION 'Google sign-in required' USING ERRCODE = '42501';
  END IF;
  SELECT community_id INTO v_id
  FROM public.community_invites
  WHERE token = p_token
    AND NOT revoked
    AND (expires_at IS NULL OR expires_at > now())
    AND (max_uses IS NULL OR uses < max_uses)
  FOR UPDATE;
  IF v_id IS NULL THEN RAISE EXCEPTION 'invite link is invalid or expired'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.community_members
    WHERE community_id = v_id AND user_id = auth.uid() AND banned
  ) THEN RAISE EXCEPTION 'you are blocked'; END IF;

  INSERT INTO public.community_members(community_id, user_id, role)
  VALUES (v_id, auth.uid(), 'member')
  ON CONFLICT DO NOTHING
  RETURNING user_id INTO v_joined_user;

  IF v_joined_user IS NOT NULL THEN
    UPDATE public.community_invites SET uses = uses + 1 WHERE token = p_token;
  END IF;
  RETURN v_id;
END;
$function$;

-- Keep the declared boolean result non-null for poll options with no votes.
CREATE OR REPLACE FUNCTION public.community_poll_results(p_poll uuid)
RETURNS TABLE(option_id uuid, label text, vote_count bigint, voted_by_me boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT o.id, o.label, count(v.option_id), COALESCE(bool_or(v.user_id = auth.uid()), false)
  FROM public.community_poll_options o
  JOIN public.community_polls p ON p.id = o.poll_id
  LEFT JOIN public.community_poll_votes v ON v.option_id = o.id
  WHERE p.id = p_poll
    AND private.is_google_oauth_session()
    AND (public.is_community_member(p.community_id)
      OR EXISTS (SELECT 1 FROM public.communities c WHERE c.id = p.community_id AND c.is_public))
  GROUP BY o.id, o.label, o.position
  ORDER BY o.position;
$function$;

CREATE INDEX IF NOT EXISTS user_blocks_blocked_id_idx
ON public.user_blocks(blocked_id);
