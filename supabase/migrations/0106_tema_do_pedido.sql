-- Pedido dela (2026-12-16): os pedidos de oração dentro do plano viravam
-- "uma lista enorme". Cada pedido passa a ter um TEMA, escolhido por quem
-- pede — a Súplica mostra os pedidos por tema e, à parte, os feitos em
-- grupo.
--
--   · group_prayer_requests.category: o tema. Nulo = sem tema (todos os
--     pedidos de antes), que a tela mostra como "Outros".
--   · get_my_prayer_requests e get_prayer_requests_feed devolvem `category`
--     no FIM da tabela de retorno — o resto é igual ao que já rodava
--     (o cliente antigo ignora a coluna a mais). Mudar o RETURNS TABLE
--     exige apagar e recriar a função.
--   · set_prayer_request_category: só quem pediu troca o tema. A tabela
--     não tem política de UPDATE (o status e a resposta também só mudam
--     por RPC); esta mexe só nessa coluna.
--
-- Ordem: rodar ANTES de publicar o cliente que grava o tema.

alter table public.group_prayer_requests
  add column if not exists category text;

alter table public.group_prayer_requests
  drop constraint if exists group_prayer_requests_category_check;
alter table public.group_prayer_requests
  add constraint group_prayer_requests_category_check
  check (category is null or category in ('saude', 'familia', 'trabalho', 'espiritual', 'relacionamentos', 'outros'));

-- ── get_my_prayer_requests ──────────────────────────────────────────────
drop function if exists public.get_my_prayer_requests(int);

create function public.get_my_prayer_requests(max_n int default 100)
returns table (
  id uuid, body text, scope text, group_id uuid, group_name text, is_mine boolean,
  status text, resposta text, nota_resposta text,
  created_at timestamptz, respondido_em timestamptz,
  pray_count bigint, days_prayed bigint, already_prayed_today boolean, comment_count bigint,
  category text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.id, r.body, r.scope, r.group_id, g.name,
    r.user_id = auth.uid(),
    r.status, r.resposta, r.nota_resposta,
    r.created_at, r.respondido_em,
    coalesce(cnt.people, 0),
    coalesce(cnt.mine_days, 0),
    coalesce(cnt.prayed_today, false),
    coalesce(cc.n, 0),
    r.category
  from public.group_prayer_requests r
  left join public.reading_groups g on g.id = r.group_id
  left join lateral (
    select
      count(distinct gi.user_id) as people,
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
    or (r.status = 'open' and r.scope = 'group' and public.is_group_member(r.group_id))
  order by (r.status = 'open') desc, r.created_at desc
  limit max_n;
$$;

revoke all on function public.get_my_prayer_requests(int) from public, anon;
grant execute on function public.get_my_prayer_requests(int) to authenticated, service_role;

-- ── get_prayer_requests_feed ────────────────────────────────────────────
drop function if exists public.get_prayer_requests_feed(uuid, int);

create function public.get_prayer_requests_feed(target_group_id uuid default null, max_n int default 50)
returns table (
  id uuid, body text, anonymous boolean, author_id uuid, author_name text, is_mine boolean,
  scope text, group_id uuid, group_name text, status text, created_at timestamptz,
  pray_count bigint, already_prayed boolean, already_prayed_ever boolean,
  category text
)
language sql
stable
security definer
set search_path = public
as $$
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
    ),
    r.category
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
$$;

revoke all on function public.get_prayer_requests_feed(uuid, int) from public, anon;
grant execute on function public.get_prayer_requests_feed(uuid, int) to authenticated, service_role;

-- ── set_prayer_request_category ─────────────────────────────────────────
create or replace function public.set_prayer_request_category(target_request_id uuid, new_category text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if new_category is not null
     and new_category not in ('saude', 'familia', 'trabalho', 'espiritual', 'relacionamentos', 'outros') then
    raise exception 'invalid_category';
  end if;
  update public.group_prayer_requests
  set category = new_category
  where id = target_request_id and user_id = auth.uid();
  if not found then
    raise exception 'not_found_or_not_owner';
  end if;
end;
$$;

revoke all on function public.set_prayer_request_category(uuid, text) from public, anon;
grant execute on function public.set_prayer_request_category(uuid, text) to authenticated, service_role;
