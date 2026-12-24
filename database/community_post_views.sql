-- Count unique signed-in members who have actually seen a channel post.
-- The backing table stays in the non-exposed private schema. Clients can only
-- reach it through the membership-checked RPC functions below.

create table if not exists private.community_post_views (
  message_id bigint not null references public.messages(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  first_viewed_at timestamptz not null default now(),
  primary key (message_id, viewer_id)
);

alter table private.community_post_views enable row level security;
revoke all on table private.community_post_views from public, anon, authenticated;

create or replace function public.record_community_post_view(p_message_id bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer_id uuid := auth.uid();
  v_community_id uuid;
  v_count bigint;
begin
  if v_viewer_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select m.community_id
    into v_community_id
    from public.messages as m
    join public.communities as c on c.id = m.community_id and c.kind = 'channel'
   where m.id = p_message_id;

  if v_community_id is null then
    raise exception 'Channel post is unavailable' using errcode = 'P0002';
  end if;

  if not exists (
    select 1
      from public.community_members as cm
     where cm.community_id = v_community_id
       and cm.user_id = v_viewer_id
       and cm.banned is not true
  ) then
    raise exception 'Community membership required' using errcode = '42501';
  end if;

  insert into private.community_post_views (message_id, viewer_id)
  values (p_message_id, v_viewer_id)
  on conflict (message_id, viewer_id) do nothing;

  select count(*)::bigint
    into v_count
    from private.community_post_views as pv
   where pv.message_id = p_message_id;

  return v_count;
end;
$$;

revoke all on function public.record_community_post_view(bigint) from public, anon;
grant execute on function public.record_community_post_view(bigint) to authenticated;

create or replace function public.get_community_post_view_counts(
  p_community_id uuid,
  p_message_ids bigint[]
)
returns table (message_id bigint, views bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer_id uuid := auth.uid();
begin
  if v_viewer_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if not exists (
    select 1
      from public.community_members as cm
     where cm.community_id = p_community_id
       and cm.user_id = v_viewer_id
       and cm.banned is not true
  ) then
    raise exception 'Community membership required' using errcode = '42501';
  end if;

  return query
  select requested.id,
         count(pv.viewer_id)::bigint
    from (
      select distinct unnest(coalesce(p_message_ids, array[]::bigint[])) as id
    ) as requested
    join public.messages as m
      on m.id = requested.id
     and m.community_id = p_community_id
    join public.communities as c
      on c.id = m.community_id
     and c.kind = 'channel'
    left join private.community_post_views as pv
      on pv.message_id = requested.id
   group by requested.id;
end;
$$;

revoke all on function public.get_community_post_view_counts(uuid, bigint[]) from public, anon;
grant execute on function public.get_community_post_view_counts(uuid, bigint[]) to authenticated;
