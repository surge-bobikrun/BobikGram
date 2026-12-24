-- Preserve intended Google OAuth and messenger guard conditions.
-- PostgreSQL combines permissive policies with OR; guard policies must be RESTRICTIVE
-- so they are ANDed with the actual access-granting policies.

DROP POLICY IF EXISTS bobikgram_google_oauth_required ON public.profiles;
CREATE POLICY bobikgram_google_oauth_required ON public.profiles
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (private.is_google_oauth_session())
  WITH CHECK (private.is_google_oauth_session());

DROP POLICY IF EXISTS bobikgram_google_oauth_required ON public.profile_directory;
CREATE POLICY bobikgram_google_oauth_required ON public.profile_directory
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (private.is_google_oauth_session())
  WITH CHECK (private.is_google_oauth_session());

DROP POLICY IF EXISTS bobikgram_google_oauth_required ON public.conversations;
CREATE POLICY bobikgram_google_oauth_required ON public.conversations
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (private.is_google_oauth_session())
  WITH CHECK (private.is_google_oauth_session());

DROP POLICY IF EXISTS bobikgram_google_oauth_required ON public.conversation_members;
CREATE POLICY bobikgram_google_oauth_required ON public.conversation_members
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (private.is_google_oauth_session())
  WITH CHECK (private.is_google_oauth_session());

DROP POLICY IF EXISTS bobikgram_google_oauth_required ON public.messages;
CREATE POLICY bobikgram_google_oauth_required ON public.messages
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (private.is_google_oauth_session())
  WITH CHECK (private.is_google_oauth_session());

-- These policies are guards, not independent grants. Make them restrictive to
-- prevent their predicates from granting access through permissive OR semantics.
DROP POLICY IF EXISTS messages_community_history_visibility ON public.messages;
CREATE POLICY messages_community_history_visibility ON public.messages
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    (community_id IS NULL)
    OR (
      NOT EXISTS (
        SELECT 1 FROM public.communities c
        WHERE c.id = messages.community_id
          AND c.history_visibility = 'hidden'
          AND NOT EXISTS (
            SELECT 1 FROM public.community_members admin_member
            WHERE admin_member.community_id = c.id
              AND admin_member.user_id = (SELECT auth.uid())
              AND admin_member.role = ANY (ARRAY['owner','admin'])
          )
          AND NOT EXISTS (
            SELECT 1 FROM public.community_members visible_member
            WHERE visible_member.community_id = c.id
              AND visible_member.user_id = (SELECT auth.uid())
              AND messages.created_at >= visible_member.joined_at
          )
      )
    )
  );

DROP POLICY IF EXISTS messages_direct_block_guard ON public.messages;
CREATE POLICY messages_direct_block_guard ON public.messages
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    community_id IS NOT NULL
    OR conversation_id IS NULL
    OR NOT private.is_direct_message_blocked(conversation_id)
  );

DROP POLICY IF EXISTS messages_reply_target_guard ON public.messages;
CREATE POLICY messages_reply_target_guard ON public.messages
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    private.reply_target_matches(reply_to, conversation_id, community_id)
  );
