-- Сохраняем отметку прочтения сообщества на сервере, а не только в localStorage.
-- Существующие отметки на устройствах будут объединены клиентом с этим значением.

ALTER TABLE public.community_members
  ADD COLUMN IF NOT EXISTS last_read_at timestamptz;

UPDATE public.community_members
   SET last_read_at = coalesce(joined_at, now())
 WHERE last_read_at IS NULL;

ALTER TABLE public.community_members
  ALTER COLUMN last_read_at SET DEFAULT now();

ALTER TABLE public.community_members
  ALTER COLUMN last_read_at SET NOT NULL;

CREATE OR REPLACE FUNCTION public.mark_community_read(
  p_community_id uuid,
  p_last_read_at timestamptz DEFAULT now()
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_read_at timestamptz;
BEGIN
  IF v_uid IS NULL OR NOT private.is_google_oauth_session() THEN
    RAISE EXCEPTION 'Требуется вход через Google' USING ERRCODE = '42501';
  END IF;

  IF p_last_read_at IS NOT NULL AND p_last_read_at > now() + interval '1 minute' THEN
    RAISE EXCEPTION 'Нельзя отметить будущие сообщения прочитанными' USING ERRCODE = '22023';
  END IF;

  UPDATE public.community_members
     SET last_read_at = greatest(last_read_at, coalesce(p_last_read_at, now()))
   WHERE community_id = p_community_id
     AND user_id = v_uid
     AND banned IS NOT TRUE
  RETURNING last_read_at INTO v_read_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Участие в сообществе не найдено' USING ERRCODE = '42501';
  END IF;

  RETURN v_read_at;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_community_read(uuid,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_community_read(uuid,timestamptz) TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime'
       AND schemaname = 'public'
       AND tablename = 'community_members'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.community_members;
  END IF;
END;
$$;
