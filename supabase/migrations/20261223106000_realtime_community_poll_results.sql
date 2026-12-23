-- Publish safe poll-row updates as a result-change signal.
-- Vote rows stay protected by their existing RLS policies, including anonymous poll privacy.

ALTER TABLE public.community_polls
  ADD COLUMN IF NOT EXISTS results_updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.cast_community_vote(p_poll uuid,p_option uuid)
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

  SELECT multiple_answers, community_id
    INTO v_multiple, v_community
    FROM public.community_polls
   WHERE id = p_poll
     AND (closes_at IS NULL OR closes_at > now())
   FOR UPDATE;

  IF v_community IS NULL THEN
    RAISE EXCEPTION 'poll is closed or missing';
  END IF;

  IF NOT public.is_community_member(v_community) THEN
    RAISE EXCEPTION 'join the community to vote';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.community_poll_options
     WHERE id = p_option AND poll_id = p_poll
  ) THEN
    RAISE EXCEPTION 'invalid poll option';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.community_poll_votes
     WHERE poll_id = p_poll AND option_id = p_option AND user_id = auth.uid()
  ) THEN
    DELETE FROM public.community_poll_votes
     WHERE poll_id = p_poll AND option_id = p_option AND user_id = auth.uid();
  ELSE
    IF NOT v_multiple THEN
      DELETE FROM public.community_poll_votes
       WHERE poll_id = p_poll AND user_id = auth.uid();
    END IF;
    INSERT INTO public.community_poll_votes(poll_id, option_id, user_id)
    VALUES (p_poll, p_option, auth.uid())
    ON CONFLICT DO NOTHING;
  END IF;

  UPDATE public.community_polls
     SET results_updated_at = clock_timestamp()
   WHERE id = p_poll;
END;
$function$;

DO $block$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime'
       AND schemaname = 'public'
       AND tablename = 'community_polls'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.community_polls;
  END IF;
END
$block$;
