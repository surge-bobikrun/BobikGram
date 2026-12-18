-- Fetch poll aggregates in one round trip by reusing the visibility-checked
-- aggregate RPC. Vote identities are never returned.
CREATE OR REPLACE FUNCTION public.community_poll_results_batch(p_poll_ids uuid[])
RETURNS TABLE(
  poll_id uuid,
  option_id uuid,
  label text,
  vote_count bigint,
  voted_by_me boolean
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  WITH requested AS (
    SELECT x.poll_id, min(x.ordinality) AS ordinality
    FROM unnest(COALESCE(p_poll_ids, ARRAY[]::uuid[])) WITH ORDINALITY AS x(poll_id, ordinality)
    GROUP BY x.poll_id
  )
  SELECT requested.poll_id, result.option_id, result.label, result.vote_count, result.voted_by_me
  FROM requested
  CROSS JOIN LATERAL public.community_poll_results(requested.poll_id) AS result
  JOIN public.community_poll_options AS options
    ON options.id = result.option_id AND options.poll_id = requested.poll_id
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND private.is_google_oauth_session()
  ORDER BY requested.ordinality, options.position;
$function$;

REVOKE ALL ON FUNCTION public.community_poll_results_batch(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.community_poll_results_batch(uuid[]) TO authenticated;
