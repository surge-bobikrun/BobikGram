alter table public.community_comments
  add column if not exists edited_at timestamptz,
  add column if not exists reactions jsonb not null default '{}'::jsonb,
  add column if not exists reply_to bigint,
  add column if not exists kind text not null default 'text',
  add column if not exists file_url text,
  add column if not exists file_name text,
  add column if not exists file_mime text,
  add column if not exists file_size bigint,
  add column if not exists file_path text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.community_comments'::regclass
       and conname = 'community_comments_reply_scope_uq'
  ) then
    alter table public.community_comments
      add constraint community_comments_reply_scope_uq unique (id, community_id, post_id);
  end if;
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.community_comments'::regclass
       and conname = 'community_comments_reply_scope_fk'
  ) then
    alter table public.community_comments
      add constraint community_comments_reply_scope_fk
      foreign key (reply_to, community_id, post_id)
      references public.community_comments (id, community_id, post_id)
      on delete set null (reply_to);
  end if;
end;
$$;

drop policy if exists community_comments_add on public.community_comments;
create policy community_comments_add
  on public.community_comments for insert to authenticated
  with check (
    sender = (select auth.uid())
    and is_community_member(community_id)
    and exists (
      select 1 from public.communities as c
       where c.id = community_comments.community_id
         and c.kind = 'channel'
         and c.comments_enabled
    )
    and (
      reply_to is null
      or exists (
        select 1 from public.community_comments as parent
         where parent.id = community_comments.reply_to
           and parent.community_id = community_comments.community_id
           and parent.post_id = community_comments.post_id
      )
    )
  );

drop policy if exists community_comments_delete on public.community_comments;
create policy community_comments_delete
  on public.community_comments for delete to authenticated
  using (sender = (select auth.uid()) or is_community_admin(community_id));
grant delete on public.community_comments to authenticated;

create or replace function public.toggle_community_comment_reaction(
  p_comment_id bigint,
  p_emoji text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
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

  select c.community_id, coalesce(c.reactions, '{}'::jsonb)
    into v_community_id, v_reactions
    from public.community_comments as c
   where c.id = p_comment_id
   for update;
  if not found then
    raise exception 'Comment is unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.community_members as cm
     where cm.community_id = v_community_id
       and cm.user_id = v_user_id
       and cm.banned is not true
  ) then
    raise exception 'Community membership required' using errcode = '42501';
  end if;

  v_ids := coalesce(v_reactions -> p_emoji, '[]'::jsonb);
  if v_ids ? v_user_id::text then
    select coalesce(jsonb_agg(item.value order by item.ordinality), '[]'::jsonb)
      into v_ids
      from jsonb_array_elements_text(v_ids) with ordinality as item(value, ordinality)
     where item.value <> v_user_id::text;
  else
    v_ids := v_ids || to_jsonb(v_user_id::text);
  end if;

  if jsonb_array_length(v_ids) = 0 then
    v_reactions := v_reactions - p_emoji;
  else
    v_reactions := jsonb_set(v_reactions, array[p_emoji], v_ids, true);
  end if;
  update public.community_comments set reactions = v_reactions where id = p_comment_id;
  return v_reactions;
end;
$$;

revoke all on function public.toggle_community_comment_reaction(bigint, text) from public, anon;
grant execute on function public.toggle_community_comment_reaction(bigint, text) to authenticated;
