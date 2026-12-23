-- Multi-photo albums are stored as one messages row with a JSON item list.
-- All attachment paths are queued for storage cleanup when that row is deleted.
-- Paths must belong to the message sender and exact conversation/community scope.

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_kind_check;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_kind_check
  CHECK (kind = ANY (ARRAY[
    'text'::text,'image'::text,'video'::text,'audio'::text,'voice'::text,
    'document'::text,'music'::text,'sticker'::text,'gif'::text,'circle'::text,
    'poll'::text,'contact'::text,'album'::text
  ]));

CREATE OR REPLACE FUNCTION private.queue_deleted_message_media()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_url text;
  v_parts text[];
  v_album jsonb;
  v_item jsonb;
  v_path text;
  v_bucket text;
  v_scope uuid;
  v_prefix text;
  v_index integer := 0;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.deleted IS TRUE OR NEW.deleted IS NOT TRUE THEN
      RETURN NEW;
    END IF;
  END IF;

  v_url := OLD.file_url;

  IF v_url IS NOT NULL THEN
    v_parts := regexp_match(v_url, '/object/(?:public|sign|authenticated)/([^/]+)/([^?]+)');
    IF v_parts IS NOT NULL
       AND v_parts[1] IN ('chat-media', 'community-media', 'avatars', 'stickers')
       AND length(v_parts[2]) > 0 THEN
      INSERT INTO private.antispam_storage_deletions(bucket_id, object_name)
      SELECT v_parts[1], v_parts[2]
      WHERE NOT EXISTS (
        SELECT 1 FROM private.antispam_storage_deletions q
         WHERE q.bucket_id = v_parts[1] AND q.object_name = v_parts[2]
      );
    END IF;
  END IF;

  IF OLD.kind = 'album' THEN
    BEGIN
      v_album := OLD.body::jsonb;
    EXCEPTION WHEN others THEN
      v_album := NULL;
    END;

    IF jsonb_typeof(v_album -> 'items') = 'array' THEN
      IF OLD.community_id IS NOT NULL THEN
        v_bucket := 'community-media';
        v_scope := OLD.community_id;
      ELSIF OLD.conversation_id IS NOT NULL THEN
        v_bucket := 'chat-media';
        v_scope := OLD.conversation_id;
      ELSE
        v_bucket := NULL;
        v_scope := NULL;
      END IF;

      IF v_bucket IS NOT NULL AND v_scope IS NOT NULL AND OLD.sender IS NOT NULL THEN
        v_prefix := v_scope::text || '/' || OLD.sender::text || '/';
        FOR v_item IN SELECT value FROM jsonb_array_elements(v_album -> 'items')
        LOOP
          v_index := v_index + 1;
          v_path := v_item ->> 'path';
          IF v_path IS NULL OR v_path = '' OR v_path NOT LIKE v_prefix || '%' THEN
            CONTINUE;
          END IF;
          IF position('/' in substring(v_path FROM length(v_prefix) + 1)) = 0
             OR position('..' in v_path) > 0 THEN
            CONTINUE;
          END IF;
          IF v_index = 1 AND v_url IS NOT NULL AND v_parts IS NOT NULL THEN
            CONTINUE;
          END IF;
          INSERT INTO private.antispam_storage_deletions(bucket_id, object_name)
          SELECT v_bucket, v_path
          WHERE NOT EXISTS (
            SELECT 1 FROM private.antispam_storage_deletions q
             WHERE q.bucket_id = v_bucket AND q.object_name = v_path
          );
        END LOOP;
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.queue_deleted_message_media() FROM PUBLIC, anon, authenticated;
