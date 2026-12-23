-- Shared message pins: visible to every member of the corresponding chat.
-- Chat-list pins remain per-user and continue to live in user_settings.

CREATE TABLE IF NOT EXISTS public.message_pins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE,
  community_id uuid REFERENCES public.communities(id) ON DELETE CASCADE,
  message_id bigint NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  pinned_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT message_pins_one_scope CHECK (
    (conversation_id IS NOT NULL AND community_id IS NULL)
    OR (conversation_id IS NULL AND community_id IS NOT NULL)
  ),
  CONSTRAINT message_pins_conversation_unique UNIQUE (conversation_id),
  CONSTRAINT message_pins_community_unique UNIQUE (community_id)
);

ALTER TABLE public.message_pins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_pins REPLICA IDENTITY FULL;

REVOKE ALL ON TABLE public.message_pins FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.message_pins TO authenticated;

CREATE POLICY message_pins_google_oauth_required
  ON public.message_pins AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (private.is_google_oauth_session())
  WITH CHECK (private.is_google_oauth_session());

CREATE POLICY message_pins_select_members
  ON public.message_pins FOR SELECT TO authenticated
  USING (
    (conversation_id IS NOT NULL AND public.is_conversation_member(conversation_id))
    OR (community_id IS NOT NULL AND public.is_community_member(community_id))
  );

CREATE POLICY message_pins_insert_members
  ON public.message_pins FOR INSERT TO authenticated
  WITH CHECK (
    pinned_by = (SELECT auth.uid())
    AND (
      (conversation_id IS NOT NULL AND public.is_conversation_member(conversation_id))
      OR (community_id IS NOT NULL AND public.is_community_member(community_id))
    )
  );

CREATE POLICY message_pins_update_members
  ON public.message_pins FOR UPDATE TO authenticated
  USING (
    (conversation_id IS NOT NULL AND public.is_conversation_member(conversation_id))
    OR (community_id IS NOT NULL AND public.is_community_member(community_id))
  )
  WITH CHECK (
    pinned_by = (SELECT auth.uid())
    AND (
      (conversation_id IS NOT NULL AND public.is_conversation_member(conversation_id))
      OR (community_id IS NOT NULL AND public.is_community_member(community_id))
    )
  );

CREATE POLICY message_pins_delete_members
  ON public.message_pins FOR DELETE TO authenticated
  USING (
    (conversation_id IS NOT NULL AND public.is_conversation_member(conversation_id))
    OR (community_id IS NOT NULL AND public.is_community_member(community_id))
  );

CREATE OR REPLACE FUNCTION private.guard_message_pin_scope()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  v_conversation_id uuid;
  v_community_id uuid;
BEGIN
  SELECT m.conversation_id, m.community_id
    INTO v_conversation_id, v_community_id
    FROM public.messages AS m
   WHERE m.id = NEW.message_id
     AND m.deleted IS NOT TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pinned message does not exist or is deleted'
      USING ERRCODE = '23503';
  END IF;

  IF NEW.conversation_id IS DISTINCT FROM v_conversation_id
     OR NEW.community_id IS DISTINCT FROM v_community_id THEN
    RAISE EXCEPTION 'Pinned message belongs to a different conversation'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.guard_message_pin_scope() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS message_pins_scope_guard ON public.message_pins;
CREATE TRIGGER message_pins_scope_guard
  BEFORE INSERT OR UPDATE ON public.message_pins
  FOR EACH ROW EXECUTE FUNCTION private.guard_message_pin_scope();

ALTER PUBLICATION supabase_realtime ADD TABLE public.message_pins;
