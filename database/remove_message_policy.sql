-- ============================================================
-- BobikGram — remove owner history and reaction restrictions
-- ============================================================
-- Run once in Supabase SQL Editor (project kjcmgughjqpurumljpbu).
-- This migration preserves anti-spam and account-access guards.
-- Anti-spam rule: 10+ messages in 10 seconds => 5-minute mute and
-- removal of that sender's messages from the preceding 5 minutes.

-- 1) Keep the existing anti-spam trigger and correct its rate window.
--    The media deletion queue remains active; deleted files are queued.
CREATE OR REPLACE FUNCTION public.enforce_message_antispam()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_count integer;
  v_muted_until timestamptz;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM NEW.sender THEN
    RAISE EXCEPTION 'sender must match authenticated user' USING ERRCODE = '42501';
  END IF;

  -- Never let a client backdate or future-date a message to evade the rate limit.
  NEW.created_at := v_now;

  INSERT INTO private.message_antispam_state
    (user_id, window_started_at, message_count, muted_until, updated_at)
  VALUES (NEW.sender, v_now - interval '10 seconds', 0, NULL, v_now)
  ON CONFLICT (user_id) DO UPDATE
    SET updated_at = EXCLUDED.updated_at
  RETURNING muted_until INTO v_muted_until;

  IF v_muted_until IS NOT NULL AND v_muted_until > v_now THEN
    RAISE EXCEPTION 'Вы временно ограничены за спам. Попробуйте позже.' USING ERRCODE = '42501';
  END IF;

  -- Count persisted messages in a rolling ten-second window. The upsert above
  -- locks this sender's state row, so concurrent sends are counted in order.
  SELECT count(*)::integer + 1 INTO v_count
  FROM public.messages m
  WHERE m.sender = NEW.sender
    AND m.created_at >= v_now - interval '10 seconds'
    AND m.created_at <= v_now;

  UPDATE private.message_antispam_state
  SET window_started_at = v_now - interval '10 seconds',
      message_count = v_count,
      updated_at = v_now
  WHERE user_id = NEW.sender;

  IF v_count >= 10 THEN
    UPDATE private.message_antispam_state
    SET muted_until = v_now + interval '5 minutes', updated_at = v_now
    WHERE user_id = NEW.sender;

    -- The existing AFTER DELETE trigger queues every attached storage object.
    DELETE FROM public.messages m
    WHERE m.sender = NEW.sender
      AND m.created_at >= v_now - interval '5 minutes';

    NEW.deleted := true;
    NEW.body := NULL;
    NEW.file_url := NULL;
    NEW.file_name := NULL;
    NEW.file_mime := NULL;
    NEW.file_size := NULL;
    NEW.reactions := '{}'::jsonb;
  END IF;

  RETURN NEW;
END;
$function$;

-- 2) Keep message ownership/integrity checks but remove per-community
--    reaction allowlists and the obsolete message-history writes.
CREATE OR REPLACE FUNCTION public.msg_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_key text;
  v_old_arr jsonb;
  v_new_arr jsonb;
  v_merged jsonb := '{}'::jsonb;
  v_keep jsonb;
  v_has_self boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;

  IF NEW.sender IS DISTINCT FROM OLD.sender
     OR NEW.receiver IS DISTINCT FROM OLD.receiver
     OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
     OR NEW.community_id IS DISTINCT FROM OLD.community_id
     OR NEW.author_mode IS DISTINCT FROM OLD.author_mode
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'message identity is immutable' USING ERRCODE = '42501';
  END IF;

  IF auth.uid() IS DISTINCT FROM OLD.sender AND (
       NEW.body IS DISTINCT FROM OLD.body
       OR NEW.file_url IS DISTINCT FROM OLD.file_url
       OR NEW.file_name IS DISTINCT FROM OLD.file_name
       OR NEW.file_mime IS DISTINCT FROM OLD.file_mime
       OR NEW.file_size IS DISTINCT FROM OLD.file_size
       OR NEW.kind IS DISTINCT FROM OLD.kind
       OR NEW.deleted IS DISTINCT FROM OLD.deleted
     ) THEN
    RAISE EXCEPTION 'only the sender can edit or delete message content' USING ERRCODE = '42501';
  END IF;

  IF NEW.reactions IS DISTINCT FROM OLD.reactions THEN
    IF jsonb_typeof(NEW.reactions) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'invalid reactions payload';
    END IF;

    FOR v_key IN
      SELECT k FROM (
        SELECT jsonb_object_keys(COALESCE(OLD.reactions, '{}'::jsonb)) AS k
        UNION
        SELECT jsonb_object_keys(COALESCE(NEW.reactions, '{}'::jsonb)) AS k
      ) keys
    LOOP
      IF v_key IS NULL OR length(v_key) > 32 THEN
        RAISE EXCEPTION 'invalid reaction';
      END IF;

      v_old_arr := COALESCE(OLD.reactions->v_key, '[]'::jsonb);
      v_new_arr := COALESCE(NEW.reactions->v_key, '[]'::jsonb);
      IF jsonb_typeof(v_old_arr) IS DISTINCT FROM 'array'
         OR jsonb_typeof(v_new_arr) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'invalid reaction members';
      END IF;
      IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_old_arr) AS e(value)
        WHERE jsonb_typeof(e.value) <> 'string'
      ) OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_new_arr) AS e(value)
        WHERE jsonb_typeof(e.value) <> 'string'
      ) THEN
        RAISE EXCEPTION 'invalid reaction member id';
      END IF;

      SELECT COALESCE(jsonb_agg(e.value ORDER BY e.ord), '[]'::jsonb)
      INTO v_keep
      FROM jsonb_array_elements(v_old_arr) WITH ORDINALITY AS e(value, ord)
      WHERE e.value #>> '{}' <> auth.uid()::text;
      v_has_self := EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_new_arr) AS e(value)
        WHERE e.value #>> '{}' = auth.uid()::text
      );
      IF v_has_self THEN
        v_keep := v_keep || jsonb_build_array(auth.uid()::text);
      END IF;
      IF jsonb_array_length(v_keep) > 0 THEN
        v_merged := v_merged || jsonb_build_object(v_key, v_keep);
      END IF;
    END LOOP;
    NEW.reactions := v_merged;
  END IF;

  IF NEW.deleted AND NOT OLD.deleted THEN
    NEW.body := NULL;
    NEW.file_url := NULL;
    NEW.reactions := '{}'::jsonb;
  ELSIF NEW.body IS DISTINCT FROM OLD.body
     OR NEW.file_url IS DISTINCT FROM OLD.file_url
     OR NEW.file_name IS DISTINCT FROM OLD.file_name
     OR NEW.kind IS DISTINCT FROM OLD.kind THEN
    NEW.edited_at := now();
  END IF;

  RETURN NEW;
END;
$function$;

-- 3) Remove only named message/reaction policy triggers. The anti-spam
--    trigger and the media-cleanup trigger are explicitly preserved.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT t.tgname
    FROM pg_trigger t
    JOIN pg_proc p ON p.oid = t.tgfoid
    WHERE t.tgrelid = 'public.messages'::regclass
      AND NOT t.tgisinternal
      AND (t.tgname ~* '(messages?[_-]?policy|reactions?[_-]?policy|message[_-]?history)'
        OR p.proname ~* '(messages?[_-]?policy|reactions?[_-]?policy|message[_-]?history)')
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.messages', r.tgname);
  END LOOP;
END $$;

-- 4) Remove custom RLS policies by their explicit message/reaction policy names.
--    Keep ordinary access rules and any anti-spam policy.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND policyname ~* '(messages?[_-]?policy|reactions?[_-]?policy|allowed[_-]?reactions?)'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- 5) Remove the owner-only history RPC before dropping its backing table.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'get_owner_message_history'
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s', r.sig);
  END LOOP;
END $$;

-- 6) Drop the obsolete history and owner-only policy. Message updates and
--    the anti-spam trigger no longer write to this table.
DO $$
BEGIN
  IF to_regclass('public.message_history') IS NOT NULL THEN
    EXECUTE 'DROP TABLE public.message_history';
  END IF;
END $$;

-- REPLICA IDENTITY FULL and the storage-deletion queue stay enabled for
-- realtime DELETE events and the media-cleanup worker.
