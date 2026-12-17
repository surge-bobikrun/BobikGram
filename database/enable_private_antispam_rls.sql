-- Keep anti-spam internals unavailable to anon/authenticated direct queries.
-- SECURITY DEFINER functions owned by postgres continue to maintain these tables.
ALTER TABLE private.message_antispam_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.antispam_storage_deletions ENABLE ROW LEVEL SECURITY;
