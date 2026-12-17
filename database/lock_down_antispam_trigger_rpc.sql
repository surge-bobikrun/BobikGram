-- Trigger-only SECURITY DEFINER function; never expose it as an RPC.
REVOKE ALL ON FUNCTION public.purge_antispam_messages_after_insert() FROM PUBLIC, anon, authenticated;
