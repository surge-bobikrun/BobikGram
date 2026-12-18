-- Return one latest visible post per requested community. SECURITY INVOKER
-- keeps the existing messages RLS policies in force for the caller.
CREATE OR REPLACE FUNCTION public.get_latest_community_messages(p_community_ids uuid[])
RETURNS TABLE(
  id bigint,
  community_id uuid,
  sender uuid,
  body text,
  kind text,
  created_at timestamptz,
  deleted boolean
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT DISTINCT ON (m.community_id)
    m.id, m.community_id, m.sender, m.body, m.kind, m.created_at, m.deleted
  FROM public.messages AS m
  WHERE m.community_id = ANY(COALESCE(p_community_ids, ARRAY[]::uuid[]))
    AND (SELECT auth.uid()) IS NOT NULL
    AND private.is_google_oauth_session()
  ORDER BY m.community_id, m.created_at DESC, m.id DESC;
$function$;

REVOKE ALL ON FUNCTION public.get_latest_community_messages(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_latest_community_messages(uuid[]) TO authenticated;
