-- Jesus' Corner — bloquear uma pessoa.
--
-- Pedido de 2026-12-09: a regra 1.2 da App Store pede que um app com
-- conteúdo de usuários deixe a própria pessoa bloquear quem a incomoda
-- (o app já tinha denúncia e o bloqueio de contas pelo admin, mas não isso).
--
-- O que bloquear faz (nos dois sentidos — nenhum dos dois vê o outro):
--   * as mensagens, posts da sala do capítulo, pedidos de oração e
--     comentários de pedido de um somem para o outro, inclusive os anônimos
--     (o filtro olha o autor de verdade, no banco);
--   * a amizade (ou o pedido pendente) é desfeita e não dá para pedir de
--     novo — o pedido novo é descartado em silêncio, sem avisar quem pediu;
--   * convites pendentes de grupo e de estudo entre os dois são apagados;
--   * o moderador que bloqueou alguém não manda mais recado para essa pessoa.
-- A pessoa bloqueada não é avisada. Os dois continuam nos grupos em comum.
--
-- Onde o filtro mora: as leituras do app passam pelas RPCs SECURITY DEFINER
-- abaixo (que ignoram RLS), então cada uma ganhou o filtro; e as tabelas
-- ganharam uma policy RESTRICTIVE de SELECT, para quem lê direto pela API.
--
-- Quem lê a lista: só quem bloqueou (RLS e get_my_blocked_users). Quem foi
-- bloqueado nunca lê a linha. Escrita só pelas RPCs block_user/unblock_user.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(user_id) on delete cascade,
  blocked_id uuid not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id, blocker_id);

alter table public.user_blocks enable row level security;
drop policy if exists "quem bloqueou ve a propria lista" on public.user_blocks;
create policy "quem bloqueou ve a propria lista" on public.user_blocks
  for select using (auth.uid() = blocker_id);

-- Os dois sentidos. Só para uso interno (das outras funções): aberta, ela
-- deixaria qualquer um descobrir se A bloqueou B.
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select a is not null and b is not null and exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon, authenticated;

-- Para as policies: sempre a partir de quem está logado.
create or replace function public.blocked_with_me(other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_blocked_between(auth.uid(), other);
$$;
revoke all on function public.blocked_with_me(uuid) from public, anon;
grant execute on function public.blocked_with_me(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Bloquear, desbloquear e a lista
-- ---------------------------------------------------------------------------

create or replace function public.block_user(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not_authenticated';
  end if;
  if target_user_id is null or target_user_id = me then
    raise exception 'invalid_target';
  end if;
  if not exists (select 1 from public.profiles where user_id = target_user_id and deleted_at is null) then
    raise exception 'invalid_target';
  end if;

  insert into public.user_blocks (blocker_id, blocked_id)
  values (me, target_user_id)
  on conflict do nothing;

  -- Amizade ou pedido pendente, em qualquer direção.
  delete from public.friendships
  where (requester_id = me and addressee_id = target_user_id)
     or (requester_id = target_user_id and addressee_id = me);

  -- Convites de grupo ainda não aceitos, de um para o outro.
  delete from public.reading_group_members
  where status = 'invited'
    and ((user_id = me and invited_by = target_user_id)
      or (user_id = target_user_id and invited_by = me));

  -- Convites para estudos, de um para o outro.
  delete from public.study_invitees si
  using public.studies st
  where st.id = si.study_id
    and ((si.invitee_id = me and st.author_id = target_user_id)
      or (si.invitee_id = target_user_id and st.author_id = me));
end;
$$;
revoke all on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;

-- Desbloquear não refaz a amizade: se quiserem, pedem de novo.
create or replace function public.unblock_user(target_user_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.user_blocks
  where blocker_id = auth.uid() and blocked_id = target_user_id;
$$;
revoke all on function public.unblock_user(uuid) from public, anon;
grant execute on function public.unblock_user(uuid) to authenticated;

create or replace function public.get_my_blocked_users()
returns table (user_id uuid, name text, avatar_url text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select b.blocked_id, p.name, p.avatar_url, b.created_at
  from public.user_blocks b
  join public.profiles p on p.user_id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;
revoke all on function public.get_my_blocked_users() from public, anon;
grant execute on function public.get_my_blocked_users() to authenticated;

-- ---------------------------------------------------------------------------
-- Pedido de amizade entre quem se bloqueou: descartado em silêncio. Vale
-- para todos os caminhos (pelo app, pelo @usuário, pelo e-mail com a
-- service role) — por isso é trigger, e não policy.
-- ---------------------------------------------------------------------------

create or replace function public.friendships_skip_blocked()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_blocked_between(new.requester_id, new.addressee_id) then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function public.friendships_skip_blocked() from public, anon, authenticated;

drop trigger if exists friendships_skip_blocked on public.friendships;
create trigger friendships_skip_blocked
  before insert on public.friendships
  for each row execute function public.friendships_skip_blocked();

-- Conta excluída (erase_user_content marca profiles.deleted_at): a lista de
-- bloqueios dela, e as linhas em que ela foi bloqueada, vão embora.
create or replace function public.user_blocks_forget_erased()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.user_blocks where blocker_id = new.user_id or blocked_id = new.user_id;
  return new;
end;
$$;
revoke all on function public.user_blocks_forget_erased() from public, anon, authenticated;

drop trigger if exists user_blocks_forget_erased on public.profiles;
create trigger user_blocks_forget_erased
  after update of deleted_at on public.profiles
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.user_blocks_forget_erased();

-- ---------------------------------------------------------------------------
-- Leitura direta pela API: as policies de SELECT continuam as mesmas, e a
-- RESTRICTIVE entra com um "e não está bloqueado".
-- ---------------------------------------------------------------------------

drop policy if exists "sem conteudo de quem se bloqueou" on public.group_comments;
create policy "sem conteudo de quem se bloqueou" on public.group_comments
  as restrictive for select using (not public.blocked_with_me(user_id));

drop policy if exists "sem conteudo de quem se bloqueou" on public.group_chapter_posts;
create policy "sem conteudo de quem se bloqueou" on public.group_chapter_posts
  as restrictive for select using (not public.blocked_with_me(user_id));

drop policy if exists "sem conteudo de quem se bloqueou" on public.group_prayer_requests;
create policy "sem conteudo de quem se bloqueou" on public.group_prayer_requests
  as restrictive for select using (not public.blocked_with_me(user_id));

drop policy if exists "sem conteudo de quem se bloqueou" on public.group_prayer_comments;
create policy "sem conteudo de quem se bloqueou" on public.group_prayer_comments
  as restrictive for select using (not public.blocked_with_me(user_id));

-- ---------------------------------------------------------------------------
-- As RPCs de leitura (copiadas da versão em produção, com o filtro novo).
-- ---------------------------------------------------------------------------

create or replace function public.get_chapter_room_posts(target_group_id uuid, target_book text, target_chapter integer)
returns table(id uuid, user_id uuid, author_name text, anonymous boolean, body text, quote_text text, quote_ref text, created_at timestamp with time zone, amen_count integer, amen_by_me boolean, is_mine boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    cp.id,
    case when cp.anonymous and cp.user_id is distinct from auth.uid() then null else cp.user_id end,
    case when cp.anonymous and cp.user_id is distinct from auth.uid() then null else p.name end,
    cp.anonymous, cp.body, cp.quote_text, cp.quote_ref, cp.created_at,
    (select count(*)::int from public.group_post_amens a where a.post_id = cp.id),
    exists (select 1 from public.group_post_amens a where a.post_id = cp.id and a.user_id = auth.uid()),
    cp.user_id = auth.uid()
  from public.group_chapter_posts cp
  left join public.profiles p on p.user_id = cp.user_id
  where cp.group_id = target_group_id and cp.book = target_book and cp.chapter = target_chapter
    and public.is_group_member(target_group_id)
    and public.has_completed_chapter(target_book, target_chapter)
    and not public.is_blocked_between(auth.uid(), cp.user_id)
  order by cp.created_at desc;
$function$;

create or replace function public.get_group_comments(target_group_id uuid)
returns table(id uuid, user_id uuid, author_name text, anonymous boolean, body text, created_at timestamp with time zone, pinned boolean, pinned_at timestamp with time zone, like_count integer, liked_by_me boolean, is_mine boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    c.id,
    case when c.anonymous and c.user_id is distinct from auth.uid() then null else c.user_id end,
    case when c.anonymous and c.user_id is distinct from auth.uid() then null else p.name end,
    c.anonymous, c.body, c.created_at, c.pinned, c.pinned_at,
    (select count(*)::int from public.group_comment_likes l where l.comment_id = c.id),
    exists (select 1 from public.group_comment_likes l where l.comment_id = c.id and l.user_id = auth.uid()),
    c.user_id = auth.uid()
  from public.group_comments c
  left join public.profiles p on p.user_id = c.user_id
  where c.group_id = target_group_id
    and public.is_group_member(target_group_id)
    and not public.is_blocked_between(auth.uid(), c.user_id)
  order by c.created_at asc;
$function$;

create or replace function public.get_group_messages(max_n integer default 100)
returns table(id uuid, kind text, group_id uuid, group_name text, author_id uuid, author_name text, author_avatar_url text, body text, context_book text, context_chapter integer, created_at timestamp with time zone, is_read boolean, locked boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
  with my_groups as (
    select m.group_id, coalesce(mr.last_read_at, m.joined_at, m.created_at, '1970-01-01'::timestamptz) as since
    from public.reading_group_members m
    left join public.message_reads mr on mr.group_id = m.group_id and mr.user_id = auth.uid()
    where m.user_id = auth.uid() and m.status = 'joined' and not m.muted
      and public.meets_min_age()
  ),
  unioned as (
    select
      p.id, 'sala_capitulo'::text as kind, p.group_id, p.user_id as author_id,
      coalesce(p.anonymous, false) as is_anonymous,
      case when public.has_completed_chapter(p.book, p.chapter) then p.body else null end as body,
      p.book as context_book, p.chapter as context_chapter,
      p.created_at,
      not public.has_completed_chapter(p.book, p.chapter) as locked
    from public.group_chapter_posts p
    join my_groups g on g.group_id = p.group_id
    where p.user_id <> auth.uid()

    union all

    select
      r.id, 'pedido_oracao'::text, r.group_id, r.user_id,
      coalesce(r.anonymous, false),
      r.body, null::text, null::integer, r.created_at, false
    from public.group_prayer_requests r
    join my_groups g on g.group_id = r.group_id
    where r.scope = 'group' and r.status = 'open' and r.user_id <> auth.uid()

    union all

    select
      c.id, 'geral'::text, c.group_id, c.user_id,
      coalesce(c.anonymous, false),
      c.body, null::text, null::integer, c.created_at, false
    from public.group_comments c
    join my_groups g on g.group_id = c.group_id
    where c.user_id <> auth.uid()
  )
  select
    u.id, u.kind, u.group_id, rg.name,
    case when u.is_anonymous then null else u.author_id end,
    case when u.is_anonymous then null else pr.name end,
    case when u.is_anonymous then null else pr.avatar_url end,
    u.body, u.context_book, u.context_chapter, u.created_at,
    (u.created_at <= g.since) as is_read,
    u.locked
  from unioned u
  join my_groups g on g.group_id = u.group_id
  join public.reading_groups rg on rg.id = u.group_id
  left join public.profiles pr on pr.user_id = u.author_id
  where not public.is_blocked_between(auth.uid(), u.author_id)
  order by (u.created_at <= g.since) asc, u.created_at desc
  limit max_n;
$function$;

create or replace function public.get_group_messages_summary()
returns table(group_id uuid, group_name text, unread_count integer, total_count integer)
language sql
stable security definer
set search_path to 'public'
as $function$
  with my_groups as (
    select m.group_id, coalesce(mr.last_read_at, m.joined_at, m.created_at, '1970-01-01'::timestamptz) as since
    from public.reading_group_members m
    left join public.message_reads mr on mr.group_id = m.group_id and mr.user_id = auth.uid()
    where m.user_id = auth.uid() and m.status = 'joined' and not m.muted
      and public.meets_min_age()
  )
  select
    g.group_id,
    rg.name,
    (
      (select count(*)::int from public.group_chapter_posts p where p.group_id = g.group_id and p.user_id <> auth.uid() and p.created_at > g.since and not public.is_blocked_between(auth.uid(), p.user_id))
      + (select count(*)::int from public.group_prayer_requests r where r.group_id = g.group_id and r.scope = 'group' and r.status = 'open' and r.user_id <> auth.uid() and r.created_at > g.since and not public.is_blocked_between(auth.uid(), r.user_id))
      + (select count(*)::int from public.group_comments c where c.group_id = g.group_id and c.user_id <> auth.uid() and c.created_at > g.since and not public.is_blocked_between(auth.uid(), c.user_id))
    ) as unread_count,
    (
      (select count(*)::int from public.group_chapter_posts p where p.group_id = g.group_id and p.user_id <> auth.uid() and not public.is_blocked_between(auth.uid(), p.user_id))
      + (select count(*)::int from public.group_prayer_requests r where r.group_id = g.group_id and r.scope = 'group' and r.status = 'open' and r.user_id <> auth.uid() and not public.is_blocked_between(auth.uid(), r.user_id))
      + (select count(*)::int from public.group_comments c where c.group_id = g.group_id and c.user_id <> auth.uid() and not public.is_blocked_between(auth.uid(), c.user_id))
    ) as total_count
  from my_groups g
  join public.reading_groups rg on rg.id = g.group_id;
$function$;

create or replace function public.get_prayer_request_comments(target_request_id uuid)
returns table(id uuid, body text, user_id uuid, author_name text, created_at timestamp with time zone, is_mine boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
  select c.id, c.body, c.user_id, p.name, c.created_at, c.user_id = auth.uid()
  from public.group_prayer_comments c
  join public.profiles p on p.user_id = c.user_id
  where c.prayer_request_id = target_request_id
    and public.can_see_prayer_request(target_request_id)
    and not public.is_blocked_between(auth.uid(), c.user_id)
    and not public.is_blocked_between(auth.uid(), (select r.user_id from public.group_prayer_requests r where r.id = target_request_id))
  order by c.created_at asc;
$function$;

create or replace function public.get_prayer_requests_feed(target_group_id uuid default null::uuid, max_n integer default 50)
returns table(id uuid, body text, anonymous boolean, author_id uuid, author_name text, is_mine boolean, scope text, group_id uuid, group_name text, status text, created_at timestamp with time zone, pray_count bigint, already_prayed boolean, already_prayed_ever boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    r.id,
    r.body,
    r.anonymous,
    case when r.anonymous and r.user_id <> auth.uid() then null else r.user_id end,
    case when r.anonymous and r.user_id <> auth.uid() then null else p.name end,
    r.user_id = auth.uid(),
    r.scope,
    r.group_id,
    g.name,
    r.status,
    r.created_at,
    coalesce(cnt.n, 0),
    exists (
      select 1 from public.group_prayer_intentions gi
      where gi.prayer_request_id = r.id and gi.user_id = auth.uid() and gi.prayed_date = current_date
    ),
    exists (
      select 1 from public.group_prayer_intentions gi
      where gi.prayer_request_id = r.id and gi.user_id = auth.uid()
    )
  from public.group_prayer_requests r
  join public.profiles p on p.user_id = r.user_id
  left join public.reading_groups g on g.id = r.group_id
  left join lateral (
    select count(distinct gi2.user_id) as n
    from public.group_prayer_intentions gi2
    where gi2.prayer_request_id = r.id
  ) cnt on true
  where r.status = 'open'
    and (target_group_id is null or r.group_id = target_group_id)
    and (
      r.user_id = auth.uid()
      or (r.scope = 'group' and public.is_group_member(r.group_id))
      or (r.scope = 'friends' and public.is_friend_with(r.user_id))
    )
    and not public.is_blocked_between(auth.uid(), r.user_id)
  order by r.created_at desc
  limit max_n;
$function$;

-- Amigos de um amigo: sem quem se bloqueou comigo.
create or replace function public.get_friend_friends_list(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  are_friends boolean;
  target_is_public boolean;
  friends_list jsonb;
begin
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and (
        (requester_id = auth.uid() and addressee_id = target_user_id)
        or (addressee_id = auth.uid() and requester_id = target_user_id)
      )
  ) into are_friends;

  if not are_friends then
    raise exception 'Vocês precisam ser amigos pra ver esse conteúdo.';
  end if;

  select is_public into target_is_public from public.profiles where user_id = target_user_id;
  if not coalesce(target_is_public, false) then
    return jsonb_build_object('isPublic', false, 'friends', '[]'::jsonb);
  end if;

  select coalesce(
    jsonb_agg(jsonb_build_object('userId', other.user_id, 'name', other.name, 'avatarUrl', other.avatar_url) order by other.name),
    '[]'::jsonb
  )
    into friends_list
    from public.friendships f
    join public.profiles other
      on other.user_id = case when f.requester_id = target_user_id then f.addressee_id else f.requester_id end
    where f.status = 'accepted' and (f.requester_id = target_user_id or f.addressee_id = target_user_id)
      and not public.is_blocked_between(auth.uid(), other.user_id);

  return jsonb_build_object('isPublic', true, 'friends', friends_list);
end;
$function$;

-- Recado do moderador: não chega a quem se bloqueou com ele.
create or replace function public.send_group_encouragement(target_group_id uuid, target_user_ids uuid[], p_message text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  gname text;
  uid uuid;
begin
  if not public.is_group_moderator(target_group_id) then
    raise exception 'Só um moderador pode escrever pros membros do grupo.';
  end if;
  if coalesce(trim(p_message), '') = '' then
    raise exception 'Escreva uma mensagem.';
  end if;

  select name into gname from public.reading_groups where id = target_group_id;

  foreach uid in array target_user_ids loop
    if public.is_group_member(target_group_id, uid) and not public.is_blocked_between(auth.uid(), uid) then
      insert into public.notifications (user_id, type, title, body)
      values (uid, 'group_encouragement', 'Mensagem de ' || coalesce(gname, 'seu grupo'), p_message);
    end if;
  end loop;
end;
$function$;
