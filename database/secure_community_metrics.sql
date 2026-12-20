-- Keep protected tables inaccessible directly, including when a client uses
-- a SQL route that knows the schema name. The private functions below enforce
-- membership and are called only by SECURITY INVOKER public RPC wrappers.

drop policy if exists community_post_views_no_direct_access on private.community_post_views;
create policy community_post_views_no_direct_access on private.community_post_views
  for all to authenticated using (false) with check (false);
create index if not exists community_post_views_viewer_id_idx
  on private.community_post_views (viewer_id);
create index if not exists community_comments_reply_scope_idx
  on public.community_comments (reply_to, community_id, post_id)
  where reply_to is not null;
grant usage on schema private to authenticated;

create or replace function private.record_community_post_view(p_message_id bigint)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  v_viewer_id uuid := auth.uid();
  v_community_id uuid;
  v_count bigint;
begin
  if v_viewer_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  select m.community_id into v_community_id
    from public.messages as m
    join public.communities as c on c.id = m.community_id and c.kind = 'channel'
   where m.id = p_message_id;
  if v_community_id is null then
    raise exception 'Channel post is unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.community_members as cm
     where cm.community_id = v_community_id
       and cm.user_id = v_viewer_id
       and cm.banned is not true
  ) then
    raise exception 'Community membership required' using errcode = '42501';
  end if;
  insert into private.community_post_views (message_id, viewer_id)
  values (p_message_id, v_viewer_id)
  on conflict (message_id, viewer_id) do nothing;
  select count(*)::bigint into v_count
    from private.community_post_views as pv
   where pv.message_id = p_message_id;
  return v_count;
end;
$$;
revoke all on function private.record_community_post_view(bigint) from public, anon;
grant execute on function private.record_community_post_view(bigint) to authenticated;
create or replace function public.record_community_post_view(p_message_id bigint)
returns bigint language sql security invoker set search_path = ''
as $$ select private.record_community_post_view(p_message_id) $$;
revoke all on function public.record_community_post_view(bigint) from public, anon;
grant execute on function public.record_community_post_view(bigint) to authenticated;

create or replace function private.get_community_post_view_counts(p_community_id uuid,p_message_ids bigint[])
returns table (message_id bigint, views bigint)
language plpgsql security definer set search_path = ''
as $$
declare
  v_viewer_id uuid := auth.uid();
begin
  if v_viewer_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.community_members as cm
     where cm.community_id = p_community_id
       and cm.user_id = v_viewer_id
       and cm.banned is not true
  ) then
    raise exception 'Community membership required' using errcode = '42501';
  end if;
  return query
  select requested.id,count(pv.viewer_id)::bigint
    from (select distinct unnest(coalesce(p_message_ids,array[]::bigint[])) as id) as requested
    join public.messages as m on m.id=requested.id and m.community_id=p_community_id
    join public.communities as c on c.id=m.community_id and c.kind='channel'
    left join private.community_post_views as pv on pv.message_id=requested.id
   group by requested.id;
end;
$$;
revoke all on function private.get_community_post_view_counts(uuid,bigint[]) from public, anon;
grant execute on function private.get_community_post_view_counts(uuid,bigint[]) to authenticated;
create or replace function public.get_community_post_view_counts(p_community_id uuid,p_message_ids bigint[])
returns table (message_id bigint, views bigint)
language sql security invoker set search_path = ''
as $$ select * from private.get_community_post_view_counts(p_community_id,p_message_ids) $$;
revoke all on function public.get_community_post_view_counts(uuid,bigint[]) from public, anon;
grant execute on function public.get_community_post_view_counts(uuid,bigint[]) to authenticated;

create or replace function private.toggle_community_comment_reaction(p_comment_id bigint,p_emoji text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_community_id uuid;
  v_reactions jsonb;
  v_ids jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_emoji not in ('❤️','👍','🔥','😂','😢','🤮','💩','😡') then
    raise exception 'Reaction is not supported' using errcode = '22023';
  end if;
  select c.community_id,coalesce(c.reactions,'{}'::jsonb)
    into v_community_id,v_reactions
    from public.community_comments as c
   where c.id=p_comment_id
   for update;
  if not found then
    raise exception 'Comment is unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.community_members as cm
     where cm.community_id=v_community_id
       and cm.user_id=v_user_id
       and cm.banned is not true
  ) then
    raise exception 'Community membership required' using errcode = '42501';
  end if;
  v_ids:=coalesce(v_reactions->p_emoji,'[]'::jsonb);
  if v_ids ? v_user_id::text then
    select coalesce(jsonb_agg(item.value order by item.ordinality),'[]'::jsonb)
      into v_ids
      from jsonb_array_elements_text(v_ids) with ordinality as item(value,ordinality)
     where item.value<>v_user_id::text;
  else
    v_ids:=v_ids||to_jsonb(v_user_id::text);
  end if;
  if jsonb_array_length(v_ids)=0 then
    v_reactions:=v_reactions-p_emoji;
  else
    v_reactions:=jsonb_set(v_reactions,array[p_emoji],v_ids,true);
  end if;
  update public.community_comments set reactions=v_reactions where id=p_comment_id;
  return v_reactions;
end;
$$;
revoke all on function private.toggle_community_comment_reaction(bigint,text) from public, anon;
grant execute on function private.toggle_community_comment_reaction(bigint,text) to authenticated;
create or replace function public.toggle_community_comment_reaction(p_comment_id bigint,p_emoji text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.toggle_community_comment_reaction(p_comment_id,p_emoji) $$;
revoke all on function public.toggle_community_comment_reaction(bigint,text) from public, anon;
grant execute on function public.toggle_community_comment_reaction(bigint,text) to authenticated;
