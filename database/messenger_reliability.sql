-- BobikGram message reliability and anti-spam cleanup.
-- Run after remove_message_policy.sql in the Supabase SQL Editor.
-- Rule: 10 messages in a rolling 10 seconds => block for 5 minutes and
-- permanently remove that sender's messages from the preceding 5 minutes.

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

  -- Client timestamps and deleted flags cannot evade or forge moderation.
  NEW.created_at := v_now;
  NEW.deleted := false;

  INSERT INTO private.message_antispam_state
    (user_id, window_started_at, message_count, muted_until, updated_at)
  VALUES (NEW.sender, v_now - interval '10 seconds', 0, NULL, v_now)
  ON CONFLICT (user_id) DO UPDATE
    SET updated_at = EXCLUDED.updated_at
  RETURNING muted_until INTO v_muted_until;

  IF v_muted_until IS NOT NULL AND v_muted_until > v_now THEN
    RAISE EXCEPTION 'Отправка временно ограничена. Попробуйте позже.' USING ERRCODE = '42501';
  END IF;

  -- The upsert serializes concurrent sends for this account before counting.
  SELECT count(*)::integer + 1 INTO v_count
  FROM public.messages AS m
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

    -- An AFTER INSERT trigger hard-deletes this new row together with the
    -- sender's recent history, so realtime clients receive real DELETE events.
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

CREATE OR REPLACE FUNCTION public.purge_antispam_messages_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.deleted IS DISTINCT FROM true THEN
    RETURN NEW;
  END IF;

  DELETE FROM public.messages AS m
  WHERE m.sender = NEW.sender
    AND m.created_at >= NEW.created_at - interval '5 minutes'
    AND m.created_at <= NEW.created_at;

  RETURN NEW;
END;
$function$;

-- The trigger function is invoked by PostgreSQL through its trigger only;
-- clients must not be able to expose it as a SECURITY DEFINER RPC.
REVOKE ALL ON FUNCTION public.purge_antispam_messages_after_insert() FROM PUBLIC, anon, authenticated;

-- Rebind the one canonical before-insert trigger, removing duplicate triggers
-- that call the same function but preserving media-cleanup and other triggers.
DO $block$
DECLARE
  v_trigger record;
BEGIN
  FOR v_trigger IN
    SELECT t.tgname
    FROM pg_trigger AS t
    JOIN pg_proc AS p ON p.oid = t.tgfoid
    WHERE t.tgrelid = 'public.messages'::regclass
      AND NOT t.tgisinternal
      AND p.proname = 'enforce_message_antispam'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.messages', v_trigger.tgname);
  END LOOP;

  FOR v_trigger IN
    SELECT t.tgname
    FROM pg_trigger AS t
    JOIN pg_proc AS p ON p.oid = t.tgfoid
    WHERE t.tgrelid = 'public.messages'::regclass
      AND NOT t.tgisinternal
      AND p.proname = 'purge_antispam_messages_after_insert'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.messages', v_trigger.tgname);
  END LOOP;
END
$block$;

DROP TRIGGER IF EXISTS messages_antispam_before_insert ON public.messages;
DROP TRIGGER IF EXISTS messages_antispam_purge_after_insert ON public.messages;

CREATE TRIGGER messages_antispam_before_insert
BEFORE INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.enforce_message_antispam();

CREATE TRIGGER messages_antispam_purge_after_insert
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.purge_antispam_messages_after_insert();

-- Closing a direct poll preserves its results and must block later votes even
-- when a client bypasses the disabled buttons in the interface.
CREATE OR REPLACE FUNCTION public.guard_message_update_invariants()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_old_closed boolean := false;
  v_new_closed boolean := false;
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'message id is immutable' USING ERRCODE = '42501';
  END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted THEN
    RAISE EXCEPTION 'messages must be removed with DELETE' USING ERRCODE = '42501';
  END IF;

  IF OLD.kind IS DISTINCT FROM 'poll' THEN
    RETURN NEW;
  END IF;

  BEGIN
    v_old_closed := COALESCE((OLD.body::jsonb ->> 'closed')::boolean, false);
    v_new_closed := COALESCE((NEW.body::jsonb ->> 'closed')::boolean, false);
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'invalid direct poll state' USING ERRCODE = '22023';
  END;

  IF v_old_closed AND NOT v_new_closed THEN
    RAISE EXCEPTION 'a closed poll cannot be reopened' USING ERRCODE = '42501';
  END IF;
  IF v_old_closed AND NEW.reactions IS DISTINCT FROM OLD.reactions THEN
    RAISE EXCEPTION 'poll is closed' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.guard_message_update_invariants() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS messages_guard_update_invariants ON public.messages;
CREATE TRIGGER messages_guard_update_invariants
BEFORE UPDATE ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.guard_message_update_invariants();

-- Return one latest visible message per requested direct conversation. Running
-- this as the caller keeps the existing message RLS rules in force and avoids
-- one fallback query for every older chat in the list.
CREATE OR REPLACE FUNCTION public.get_latest_conversation_messages(p_conversation_ids uuid[])
RETURNS TABLE(
  id bigint,
  conversation_id uuid,
  sender uuid,
  body text,
  kind text,
  created_at timestamptz,
  read_at timestamptz,
  deleted boolean
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT DISTINCT ON (m.conversation_id)
    m.id, m.conversation_id, m.sender, m.body, m.kind,
    m.created_at, m.read_at, m.deleted
  FROM public.messages AS m
  WHERE m.conversation_id = ANY(COALESCE(p_conversation_ids, ARRAY[]::uuid[]))
    AND (SELECT auth.uid()) IS NOT NULL
    AND private.is_google_oauth_session()
  ORDER BY m.conversation_id, m.created_at DESC, m.id DESC;
$function$;
REVOKE ALL ON FUNCTION public.get_latest_conversation_messages(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_latest_conversation_messages(uuid[]) TO authenticated;

-- Forwarded messages preserve their source relationship while the original
-- exists. Use the existing id type so the migration does not assume bigint.
DO $block$
DECLARE
  v_id_type text;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod)
  INTO v_id_type
  FROM pg_attribute AS a
  WHERE a.attrelid = 'public.messages'::regclass
    AND a.attname = 'id'
    AND NOT a.attisdropped;

  IF v_id_type IS NULL THEN
    RAISE EXCEPTION 'public.messages.id column was not found';
  END IF;

  EXECUTE format('ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS forwarded_from %s', v_id_type);
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.messages'::regclass
      AND conname = 'messages_forwarded_from_fkey'
  ) THEN
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_forwarded_from_fkey
      FOREIGN KEY (forwarded_from) REFERENCES public.messages(id) ON DELETE SET NULL;
  END IF;
END
$block$;

-- Authenticated users can physically remove their own messages. Group/channel
-- owners and admins can also remove messages in communities they moderate.
DROP POLICY IF EXISTS messages_delete_own ON public.messages;
CREATE POLICY messages_delete_own
ON public.messages
FOR DELETE
TO authenticated
USING (
  sender = (SELECT auth.uid())
  OR (
    community_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.community_members AS cm
      WHERE cm.community_id = messages.community_id
        AND cm.user_id = (SELECT auth.uid())
        AND cm.role IN ('owner', 'admin')
        AND NOT cm.banned
    )
  )
);

-- Realtime DELETE events include the former row so open message caches can
-- remove it immediately. Storage cleanup remains handled by the existing
-- messages AFTER DELETE cleanup trigger.
ALTER TABLE public.messages REPLICA IDENTITY FULL;
