-- BobikGram production fixes (already applied to Supabase project kjcmgughjqpurumljpbu).
-- Re-run only when restoring this project into a database with the existing BobikGram schema.

-- Realtime DELETE events need the old conversation_id for the channel filter.
ALTER TABLE public.messages REPLICA IDENTITY FULL;

-- Queue media objects for physical deletion when a message is deleted or soft-deleted.
CREATE OR REPLACE FUNCTION private.queue_deleted_message_media()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_url text;
  v_parts text[];
  v_payload jsonb;
  v_item jsonb;
  v_bucket text;
  v_path text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.deleted IS TRUE OR NEW.deleted IS NOT TRUE OR OLD.file_url IS NULL THEN
      RETURN NEW;
    END IF;
    v_url := OLD.file_url;
  ELSE
    v_url := OLD.file_url;
  END IF;

  IF v_url IS NOT NULL THEN
    v_parts := regexp_match(v_url, '/object/(?:public|sign|authenticated)/([^/]+)/([^?]+)');
    IF v_parts IS NOT NULL
       AND v_parts[1] IN ('chat-media', 'community-media', 'avatars', 'stickers')
       AND length(v_parts[2]) > 0 THEN
      INSERT INTO private.antispam_storage_deletions(bucket_id, object_name)
      VALUES (v_parts[1], v_parts[2])
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  -- An album row points to multiple Storage objects in body.items.
  -- Queue every object on delete/soft-delete, not just its first preview file_url.
  IF OLD.kind = 'album' AND OLD.body IS NOT NULL THEN
    BEGIN
      v_payload := OLD.body::jsonb;
      IF v_payload->>'__bobikAlbum' = '1'
         AND jsonb_typeof(v_payload->'items') = 'array' THEN
        FOR v_item IN SELECT value FROM jsonb_array_elements(v_payload->'items')
        LOOP
          v_bucket := v_item->>'bucket';
          v_path := v_item->>'path';
          IF v_bucket IN ('chat-media', 'community-media')
             AND v_path IS NOT NULL AND length(v_path) > 0 THEN
            INSERT INTO private.antispam_storage_deletions(bucket_id, object_name)
            VALUES (v_bucket, v_path)
            ON CONFLICT DO NOTHING;
          END IF;
        END LOOP;
      END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      NULL;
    END;
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.queue_deleted_message_media() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS messages_queue_deleted_media ON public.messages;
CREATE TRIGGER messages_queue_deleted_media
AFTER UPDATE OF deleted OR DELETE ON public.messages
FOR EACH ROW EXECUTE FUNCTION private.queue_deleted_message_media();

-- Make avatar files private; row visibility is enforced by profile_avatars RLS.
UPDATE storage.buckets SET public = false WHERE id = 'avatars';
DROP POLICY IF EXISTS avatars_public_read ON storage.objects;
DROP POLICY IF EXISTS avatars_private_read ON storage.objects;
CREATE POLICY avatars_private_read ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'avatars'
  AND (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR EXISTS (
      SELECT 1 FROM public.profile_avatars pa
      WHERE pa.user_id::text = (storage.foldername(name))[1]
    )
  )
);

-- Remove public.message_history and its owner RPC only with
-- database/remove_message_policy.sql, after it replaces the message triggers
-- that previously wrote to the history table.

-- Create a poll and all its options in one transaction.
CREATE OR REPLACE FUNCTION public.create_community_poll(
  p_community uuid,
  p_question text,
  p_options jsonb,
  p_multiple boolean DEFAULT false,
  p_anonymous boolean DEFAULT false,
  p_closes_at timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $$
DECLARE
  v_poll_id uuid;
  v_option_count integer;
BEGIN
  IF p_question IS NULL OR length(btrim(p_question)) < 2 OR length(p_question) > 240 THEN
    RAISE EXCEPTION 'Вопрос должен содержать от 2 до 240 символов' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_options) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Варианты должны быть массивом' USING ERRCODE = '22023';
  END IF;
  SELECT count(*) INTO v_option_count FROM jsonb_array_elements_text(p_options) x;
  IF v_option_count < 2 OR v_option_count > 10 THEN
    RAISE EXCEPTION 'Нужно от 2 до 10 вариантов' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(p_options) x
    WHERE length(btrim(x)) < 1 OR length(x) > 120
  ) THEN
    RAISE EXCEPTION 'Варианты не должны быть пустыми и не должны превышать 120 символов' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.community_polls(
    community_id, question, multiple_answers, anonymous, closes_at, created_by
  )
  VALUES (
    p_community, btrim(p_question), coalesce(p_multiple,false),
    coalesce(p_anonymous,false), p_closes_at, (SELECT auth.uid())
  )
  RETURNING id INTO v_poll_id;

  INSERT INTO public.community_poll_options(poll_id,label,position)
  SELECT v_poll_id, btrim(option_text), ordinality::integer - 1
  FROM jsonb_array_elements_text(p_options) WITH ORDINALITY AS opts(option_text,ordinality);

  RETURN v_poll_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_community_poll(uuid,text,jsonb,boolean,boolean,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_community_poll(uuid,text,jsonb,boolean,boolean,timestamptz) TO authenticated;

-- Clicking an already selected community poll option removes that vote.
CREATE OR REPLACE FUNCTION public.cast_community_vote(p_poll uuid, p_option uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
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
  WHERE id = p_poll AND (closes_at IS NULL OR closes_at > now());

  IF v_community IS NULL THEN RAISE EXCEPTION 'poll is closed or missing'; END IF;
  IF NOT public.is_community_member(v_community) THEN RAISE EXCEPTION 'join the community to vote'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.community_poll_options WHERE id = p_option AND poll_id = p_poll
  ) THEN RAISE EXCEPTION 'invalid poll option'; END IF;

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
$$;
REVOKE ALL ON FUNCTION public.cast_community_vote(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_community_vote(uuid,uuid) TO authenticated;
