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

-- Restrict the owner-only history RPC through RLS rather than SECURITY DEFINER.
GRANT SELECT ON TABLE public.message_history TO authenticated;
DROP POLICY IF EXISTS message_history_owner_read ON public.message_history;
CREATE POLICY message_history_owner_read ON public.message_history
FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = '75857bef-d022-446c-b365-2a9767fb5db0'::uuid);

CREATE OR REPLACE FUNCTION public.get_owner_message_history(
  p_limit integer DEFAULT 100,
  p_before timestamp with time zone DEFAULT NULL
)
RETURNS TABLE(
  id bigint, message_id bigint, sender uuid, body text, file_url text,
  action text, at timestamp with time zone, snapshot jsonb, actor_id uuid
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS DISTINCT FROM '75857bef-d022-446c-b365-2a9767fb5db0'::uuid THEN
    RAISE EXCEPTION 'owner access only' USING errcode = '42501';
  END IF;
  RETURN QUERY
    SELECT h.id,h.message_id,h.sender,h.body,h.file_url,h.action,h.at,h.snapshot,h.actor_id
    FROM public.message_history h
    WHERE p_before IS NULL OR h.at < p_before
    ORDER BY h.at DESC, h.id DESC
    LIMIT greatest(1, least(coalesce(p_limit,100),500));
END;
$function$;
REVOKE ALL ON FUNCTION public.get_owner_message_history(integer, timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_owner_message_history(integer, timestamp with time zone) TO authenticated;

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
