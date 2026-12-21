-- Единое пространство юзернеймов людей и сообществ.
-- Существующие профили и сообщества сохраняются; миграция только резервирует
-- уже занятые имена и не позволяет двум типам сущностей занять одно имя.
-- Освобождение имени помечает запись неактивной через UPDATE, без DELETE.

CREATE TABLE IF NOT EXISTS private.username_registry (
  username text NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('profile', 'community')),
  entity_id uuid NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (username, entity_type, entity_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS username_registry_active_name_uq
  ON private.username_registry(username)
  WHERE is_active;

CREATE UNIQUE INDEX IF NOT EXISTS username_registry_active_entity_uq
  ON private.username_registry(entity_type, entity_id)
  WHERE is_active;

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

INSERT INTO private.username_registry(username, entity_type, entity_id, is_active)
SELECT lower(btrim(username)), 'profile', id, true
  FROM public.profiles
 WHERE username IS NOT NULL
UNION ALL
SELECT lower(btrim(username)), 'community', id, true
  FROM public.communities
 WHERE username IS NOT NULL
ON CONFLICT (username, entity_type, entity_id) DO UPDATE
  SET is_active = true;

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
      UPDATE private.username_registry
         SET is_active = false
       WHERE username = v_old
         AND entity_type = v_type
         AND entity_id = v_id
         AND is_active;
    END IF;
    RETURN OLD;
  END IF;

  v_id := NEW.id;
  IF NEW.username IS NOT NULL THEN
    NEW.username := lower(btrim(NEW.username));
  END IF;
  v_new := nullif(NEW.username, '');

  IF TG_OP = 'UPDATE' THEN
    v_old := nullif(lower(btrim(OLD.username)), '');
    IF v_old IS DISTINCT FROM v_new AND v_old IS NOT NULL THEN
      UPDATE private.username_registry
         SET is_active = false
       WHERE username = v_old
         AND entity_type = v_type
         AND entity_id = v_id
         AND is_active;
    END IF;
  END IF;

  IF v_new IS NOT NULL THEN
    IF v_new !~ '^[a-z0-9_]{5,32}$' THEN
      RAISE EXCEPTION 'Юзернейм должен содержать 5–32 символа: латиницу, цифры или _'
        USING ERRCODE = '22023';
    END IF;

    UPDATE private.username_registry
       SET is_active = true
     WHERE username = v_new
       AND entity_type = v_type
       AND entity_id = v_id
       AND NOT is_active;

    IF NOT FOUND THEN
      INSERT INTO private.username_registry(username, entity_type, entity_id, is_active)
      VALUES (v_new, v_type, v_id, true)
      ON CONFLICT (username) WHERE is_active DO UPDATE
        SET username = EXCLUDED.username
        WHERE private.username_registry.entity_type = EXCLUDED.entity_type
          AND private.username_registry.entity_id = EXCLUDED.entity_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Этот юзернейм уже занят человеком или сообществом'
          USING ERRCODE = '23505';
      END IF;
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
