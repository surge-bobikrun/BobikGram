-- The frontend already writes direct polls and contact cards to messages.
-- Add both kinds without removing any existing kind or touching existing rows.

ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_kind_check;

ALTER TABLE public.messages
  ADD CONSTRAINT messages_kind_check
  CHECK (kind = ANY (ARRAY[
    'text'::text,
    'image'::text,
    'video'::text,
    'audio'::text,
    'voice'::text,
    'document'::text,
    'music'::text,
    'sticker'::text,
    'gif'::text,
    'circle'::text,
    'poll'::text,
    'contact'::text
  ]));
