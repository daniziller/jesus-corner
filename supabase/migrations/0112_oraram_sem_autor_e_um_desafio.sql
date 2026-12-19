-- Jesus' Corner — decisões de 2026-12-19.
--
-- 1) "N pessoas oraram" não conta o próprio autor do pedido. As três
--    funções que devolvem pray_count passam a ignorar a oração de quem fez
--    o pedido — o número fica igual em todas as telas.
-- 2) Um grupo tem UM desafio em andamento por vez, seja o de livros
--    (reading_challenges) ou o criado com IA (group_challenges). Um gatilho
--    nas duas tabelas recusa o segundo ('group_already_has_challenge'). O
--    desafio com IA ganha "encerrar" (ended_at), para o moderador poder
--    trocar. Em 2026-12-19 nenhum grupo tinha dois ao mesmo tempo.
--
-- Seguro rodar mais de uma vez.

-- ── 1. pray_count sem o autor ─────────────────────────────────────────────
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
    where gi2.prayer_request_id = r.id and gi2.user_id <> r.user_id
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

create or replace function public.get_my_prayer_requests(max_n integer default 100)
returns table(id uuid, body text, scope text, group_id uuid, group_name text, is_mine boolean, status text, resposta text, nota_resposta text, created_at timestamp with time zone, respondido_em timestamp with time zone, pray_count bigint, days_prayed bigint, already_prayed_today boolean, comment_count bigint)
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    r.id, r.body, r.scope, r.group_id, g.name,
    r.user_id = auth.uid(),
    r.status, r.resposta, r.nota_resposta,
    r.created_at, r.respondido_em,
    coalesce(cnt.people, 0),
    coalesce(cnt.mine_days, 0),
    coalesce(cnt.prayed_today, false),
    coalesce(cc.n, 0)
  from public.group_prayer_requests r
  left join public.reading_groups g on g.id = r.group_id
  left join lateral (
    select
      count(distinct gi.user_id) filter (where gi.user_id <> r.user_id) as people,
      count(distinct gi.prayed_date) filter (where gi.user_id = auth.uid()) as mine_days,
      bool_or(gi.prayed_date = current_date and gi.user_id = auth.uid()) as prayed_today
    from public.group_prayer_intentions gi
    where gi.prayer_request_id = r.id
  ) cnt on true
  left join lateral (
    select count(*) as n from public.group_prayer_comments gc where gc.prayer_request_id = r.id
  ) cc on true
  where
    r.user_id = auth.uid()
    or (
      r.status = 'open' and r.scope = 'group' and public.is_group_member(r.group_id)
      and not public.is_blocked_between(auth.uid(), r.user_id)
    )
  order by (r.status = 'open') desc, r.created_at desc
  limit max_n;
$function$;

create or replace function public.get_supplication_requests(max_n integer default 3)
returns table(id uuid, body text, anonymous boolean, author_id uuid, author_name text, scope text, group_id uuid, group_name text, created_at timestamp with time zone, pray_count bigint, already_prayed boolean, already_prayed_ever boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    r.id, r.body, r.anonymous,
    case when r.anonymous and r.user_id <> auth.uid() then null else r.user_id end,
    case when r.anonymous and r.user_id <> auth.uid() then null else p.name end,
    r.scope, r.group_id, g.name, r.created_at,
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
    select count(distinct gi2.user_id) as n from public.group_prayer_intentions gi2
    where gi2.prayer_request_id = r.id and gi2.user_id <> r.user_id
  ) cnt on true
  where r.status = 'open'
    and (
      (r.scope = 'only_me' and r.user_id = auth.uid())
      or (r.scope = 'group' and r.user_id <> auth.uid() and public.is_group_member(r.group_id))
      or (r.scope = 'friends' and r.user_id <> auth.uid() and public.is_friend_with(r.user_id))
    )
    and not public.is_blocked_between(auth.uid(), r.user_id)
  order by cnt.n asc, r.created_at asc
  limit max_n;
$function$;

-- ── 2. Um desafio em andamento por grupo ──────────────────────────────────
alter table public.group_challenges add column if not exists ended_at timestamptz;

-- O desafio em andamento do grupo, de qualquer um dos dois tipos
-- ('books' = de livros; 'ai' = criado com IA). Só para membros do grupo.
create or replace function public.get_group_active_challenge(target_group_id uuid)
returns table (kind text, id uuid, title text)
language sql
stable security definer
set search_path = public
as $$
  select x.kind, x.id, x.title from (
    select 'books'::text as kind, c.id, coalesce(nullif(trim(c.name), ''), array_to_string(c.books, ', ')) as title, c.created_at
    from public.reading_challenges c
    where c.group_id = target_group_id and c.completed_at is null and c.ends_at > now()
    union all
    select 'ai'::text, g.id, g.title, g.created_at
    from public.group_challenges g
    where g.group_id = target_group_id and g.ended_at is null
      and g.starts_at + jsonb_array_length(g.days) > current_date
  ) x
  where public.is_group_member(target_group_id)
  order by x.created_at desc
  limit 1;
$$;

revoke all on function public.get_group_active_challenge(uuid) from public, anon;
grant execute on function public.get_group_active_challenge(uuid) to authenticated;

create or replace function public.enforce_single_group_challenge()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Duas criações ao mesmo tempo no mesmo grupo: uma espera a outra.
  perform pg_advisory_xact_lock(hashtext('group_challenge:' || new.group_id::text));
  if exists (
    select 1 from public.reading_challenges c
    where c.group_id = new.group_id and c.completed_at is null and c.ends_at > now() and c.id <> new.id
  ) or exists (
    select 1 from public.group_challenges g
    where g.group_id = new.group_id and g.ended_at is null
      and g.starts_at + jsonb_array_length(g.days) > current_date and g.id <> new.id
  ) then
    raise exception 'group_already_has_challenge';
  end if;
  return new;
end;
$$;

drop trigger if exists single_group_challenge on public.reading_challenges;
create trigger single_group_challenge
  before insert on public.reading_challenges
  for each row execute function public.enforce_single_group_challenge();

drop trigger if exists single_group_challenge on public.group_challenges;
create trigger single_group_challenge
  before insert on public.group_challenges
  for each row execute function public.enforce_single_group_challenge();

-- Moderador encerra o desafio com IA antes do fim.
create or replace function public.end_group_challenge(target_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group uuid;
begin
  select group_id into v_group from public.group_challenges where id = target_challenge_id;
  if v_group is null or not public.is_group_moderator(v_group) then
    raise exception 'Só um moderador pode encerrar o desafio do grupo.';
  end if;
  update public.group_challenges set ended_at = now() where id = target_challenge_id and ended_at is null;
end;
$$;

revoke all on function public.end_group_challenge(uuid) from public, anon;
grant execute on function public.end_group_challenge(uuid) to authenticated;
