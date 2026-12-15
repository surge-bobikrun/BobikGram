import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return Response.json({ error: "Server configuration missing" }, { status: 500 });

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = req.headers.get("x-worker-token") ?? "";
  const { data: authorized, error: authError } = await supabase.rpc("validate_antispam_worker_token", { p_token: token });
  if (authError || authorized !== true) return new Response("Unauthorized", { status: 401 });

  const { data: jobs, error: readError } = await supabase.rpc("claim_antispam_storage_deletions");
  if (readError) return Response.json({ error: readError.message }, { status: 500 });
  if (!jobs?.length) return Response.json({ processed: 0, deleted: 0, failed: 0 });

  const groups = new Map<string, typeof jobs>();
  for (const job of jobs) {
    const group = groups.get(job.bucket_id) ?? [];
    group.push(job);
    groups.set(job.bucket_id, group);
  }

  let deleted = 0;
  let failed = 0;
  for (const [bucket, items] of groups) {
    for (let i = 0; i < items.length; i += 1000) {
      const batch = items.slice(i, i + 1000);
      const paths = batch.map((item) => {
        try { return decodeURIComponent(item.object_name); }
        catch { return item.object_name; }
      });
      const { error } = await supabase.storage.from(bucket).remove(paths);
      if (error) { failed += batch.length; continue; }
      const { error: clearError } = await supabase.rpc("clear_antispam_storage_deletions", { p_ids: batch.map((item) => item.id) });
      if (clearError) failed += batch.length;
      else deleted += batch.length;
    }
  }
  return Response.json({ processed: jobs.length, deleted, failed });
});