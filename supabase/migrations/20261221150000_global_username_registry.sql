-- Единое пространство юзернеймов людей и сообществ.
-- Существующие профили и сообщества сохраняются; миграция только резервирует
-- уже занятые имена и не позволяет двум типам сущностей занять одно имя.

CREATE TABLE IF NOT EXISTS private.username_registry (
  username text PRIMARY KEY,
  entity_type text NOT NULL CHECK (entity_type IN ('profile', 'community')),
  entity_id uuid NOT NULL,
  UNIQUE (entity_type, entity_id)
);

ALTER TABLE private.username_registry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.username_registry FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (
    SELECT lower(username)
      FROM (
        SELECT username FROM public.profiles WHERE username IS NOT NULL
        UNION ALL
        SELECT username FROM public.communities WHERE username IS NOT NULL
      ) AS names
     GROUP BY lower(username)
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Найдены совпадающие юзернеймы профилей и сообществ. Сначала переименуйте дубликаты.';
  END IF;
END;
$$;

INSERT INTO private.username_registry(username, entity_type, entity_id)
SELECT lower(btrim(username)), 'profile', id
  FROM public.profiles
 WHERE username IS NOT NULL
UNION ALL
SELECT lower(btrim(username)), 'community', id
  FROM public.communities
 WHERE username IS NOT NULL
ON CONFLICT (username) DO UPDATE
  SET username = EXCLUDED.username
  WHERE private.username_registry.entity_type = EXCLUDED.entity_type
    AND private.username_registry.entity_id = EXCLUDED.entity_id;

CREATE OR REPLACE FUNCTION private.sync_username_registry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_type text;
  v_id uuid;
  v_old text;
  v_new text;
BEGIN
  v_type := CASE
    WHEN TG_TABLE_SCHEMA = 'public' AND TG_TABLE_NAME = 'profiles' THEN 'profile'
    WHEN TG_TABLE_SCHEMA = 'public' AND TG_TABLE_NAME = 'communities' THEN 'community'
    ELSE NULL
  END;

  IF v_type IS NULL THEN
    RAISE EXCEPTION 'Таблица не поддерживает регистрацию юзернеймов';
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_id := OLD.id;
    v_old := nullif(lower(btrim(OLD.username)), '');
    IF v_old IS NOT NULL THEN
      DELETE FROM private.username_registry
       WHERE username = v_old AND entity_type = v_type AND entity_id = v_id;
    END IF;
    RETURN OLD;
  END IF;

  v_id := NEW.id;
  v_new := nullif(lower(btrim(NEW.username)), '');

  IF TG_OP = 'UPDATE' THEN
    v_old := nullif(lower(btrim(OLD.username)), '');
    IF v_old IS DISTINCT FROM v_new AND v_old IS NOT NULL THEN
      DELETE FROM private.username_registry
       WHERE username = v_old AND entity_type = v_type AND entity_id = v_id;
    END IF;
  END IF;

  IF v_new IS NOT NULL THEN
    IF v_new !~ '^[a-z0-9_]{5,32}$' THEN
      RAISE EXCEPTION 'Юзернейм должен содержать 5–32 символа: латиницу, цифры или _'
        USING ERRCODE = '22023';
    END IF;

    INSERT INTO private.username_registry(username, entity_type, entity_id)
    VALUES (v_new, v_type, v_id)
    ON CONFLICT (username) DO UPDATE
      SET username = EXCLUDED.username
      WHERE private.username_registry.entity_type = EXCLUDED.entity_type
        AND private.username_registry.entity_id = EXCLUDED.entity_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Этот юзернейм уже занят человеком или сообществом'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_username_registry() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_sync_username_registry ON public.profiles;
CREATE TRIGGER profiles_sync_username_registry
  BEFORE INSERT OR UPDATE OF username OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.sync_username_registry();

DROP TRIGGER IF EXISTS communities_sync_username_registry ON public.communities;
CREATE TRIGGER communities_sync_username_registry
  BEFORE INSERT OR UPDATE OF username OR DELETE ON public.communities
  FOR EACH ROW EXECUTE FUNCTION private.sync_username_registry();
