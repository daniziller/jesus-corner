-- 0131 — Desafios variados no grupo da igreja (pedido de 2026-12-29, etapa 2
-- da Comunidade como espaço da igreja).
--
-- Além do desafio de leitura (0117/0124/0125, que não muda e continua em
-- destaque), a liderança propõe outros desafios: oração, decorar um
-- versículo, jejum, servir alguém ou um tema livre. Membro também sugere, e
-- a sugestão espera a liderança aprovar, como nos estudos (0130).
--
--   1) group_activities: os desafios de cada grupo. Marca-se todos os dias
--      ('daily') ou uma vez só até o fim ('once'). Quem propôs sai do
--      registro quando apaga a conta; o desafio e as marcas dos outros
--      continuam.
--   2) group_activity_members: quem participa e os dias que marcou. Cada um
--      vê só a própria linha. O grupo, e também a moderação, vê só quantas
--      pessoas, sem nomes nem ranking: jejum e ajuda a alguém são da pessoa
--      com Deus.
--   3) Funções: ler, sugerir, aprovar, tirar, participar e marcar. Ninguém
--      grava direto nas tabelas. No máximo 3 desafios ao mesmo tempo em cada
--      grupo, para não disputar com o de leitura.
--   4) Avisos: desafio publicado avisa o grupo; sugestão avisa quem modera.
--      No máximo 3 por dia para cada pessoa em cada grupo.
--
-- Para o app: sem a 0131 a parte Desafios do grupo não aparece; o resto
-- funciona igual. As tabelas antigas group_challenges e reading_challenges
-- (desafios de leitura) não mudam.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente. Precisa da 0072,
-- 0107, 0113 e 0128.

-- ── 1) Os desafios do grupo ─────────────────────────────────────────────
create table if not exists public.group_activities (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.reading_groups(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('prayer', 'verse', 'fasting', 'serve', 'free')),
  title text not null check (char_length(title) between 1 and 80),
  details text check (char_length(details) <= 500),
  book text check (char_length(book) <= 60),
  chapter integer,
  verse_start integer,
  verse_end integer,
  mode text not null check (mode in ('daily', 'once')),
  starts_on date not null,
  days integer not null check (days between 1 and 90),
  status text not null default 'pending' check (status in ('pending', 'published')),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  constraint group_activities_verse_check check (
    (kind = 'verse' and book is not null and coalesce(chapter between 1 and 150 and verse_start between 1 and 176 and verse_end between verse_start and verse_start + 9, false))
    or (kind <> 'verse' and book is null and chapter is null and verse_start is null and verse_end is null)
  )
);

create index if not exists group_activities_group_idx on public.group_activities (group_id, status, starts_on desc);
create index if not exists group_activities_created_by_idx on public.group_activities (created_by);

alter table public.group_activities enable row level security;

drop policy if exists "membro ve os desafios do grupo" on public.group_activities;
create policy "membro ve os desafios do grupo" on public.group_activities
  for select to authenticated
  using (
    public.is_group_member(group_id)
    and (status = 'published' or created_by = (select auth.uid()) or public.is_group_moderator(group_id))
  );

revoke all on public.group_activities from anon, authenticated;
grant select on public.group_activities to authenticated;

-- ── 2) Quem participa ───────────────────────────────────────────────────
create table if not exists public.group_activity_members (
  activity_id uuid not null references public.group_activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  done_days date[] not null default '{}' check (cardinality(done_days) <= 90),
  primary key (activity_id, user_id)
);

create index if not exists group_activity_members_user_idx on public.group_activity_members (user_id);

alter table public.group_activity_members enable row level security;

drop policy if exists "cada um ve so a propria participacao no desafio" on public.group_activity_members;
create policy "cada um ve so a propria participacao no desafio" on public.group_activity_members
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.group_activity_members from anon, authenticated;
grant select on public.group_activity_members to authenticated;

-- ── 3) Funções ──────────────────────────────────────────────────────────
-- O dia do aparelho, aceito só se for vizinho do dia do servidor (UTC): de
-- noite no Brasil o servidor já está no dia seguinte.
create or replace function private.device_day(p_today date)
returns date
language sql
stable
set search_path = ''
as $$
  select case when p_today between current_date - 1 and current_date + 1 then p_today else current_date end
$$;
revoke all on function private.device_day(date) from public, anon, authenticated;

create or replace function private.notify_group_activity(p_activity_id uuid, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select a.group_id, a.title, a.status, g.name into v
  from public.group_activities a join public.reading_groups g on g.id = a.group_id
  where a.id = p_activity_id;
  if not found then return; end if;
  insert into public.notifications (user_id, type, title, body, group_id)
  select m.user_id, 'group_activity',
         case when public.user_lang(m.user_id) = 'en'
           then case when v.status = 'published' then 'New challenge in ' else 'Challenge suggested in ' end || v.name
           else case when v.status = 'published' then 'Novo desafio em ' else 'Sugestão de desafio em ' end || v.name end,
         v.title, v.group_id
  from public.reading_group_members m
  where m.group_id = v.group_id and m.status = 'joined' and m.user_id <> p_actor
    and (v.status = 'published' or m.role = 'moderator')
    and not public.is_blocked_between(p_actor, m.user_id)
    and (select count(*) from public.notifications n
         where n.user_id = m.user_id and n.type = 'group_activity' and n.group_id = v.group_id
           and n.created_at > now() - interval '1 day') < 3;
end;
$$;
revoke all on function private.notify_group_activity(uuid, uuid) from public, anon, authenticated;

-- Quantos desafios do grupo ainda não terminaram. O trinco segura dois
-- moderadores publicando no mesmo instante.
create or replace function private.check_group_activity_slots(p_group_id uuid, p_today date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('group_activity:' || p_group_id::text));
  if (select count(*) from public.group_activities
      where group_id = p_group_id and status = 'published' and starts_on + days > p_today) >= 3 then
    raise exception 'group_activities_full';
  end if;
end;
$$;
revoke all on function private.check_group_activity_slots(uuid, date) from public, anon, authenticated;

-- Com grupo: os desafios dele, para a tela. Sem grupo: os desafios em
-- andamento de que a pessoa participa, em todos os grupos, para o Hoje.
-- Quantas pessoas vai em número, sem nomes, e só de quem ainda é do grupo.
create or replace function public.get_group_activities(p_group_id uuid, p_today date)
returns table (
  id uuid, group_id uuid, group_name text, kind text, title text, details text,
  book text, chapter integer, verse_start integer, verse_end integer,
  mode text, starts_on date, days integer, status text, author_name text, is_mine boolean,
  people bigint, people_done bigint, joined boolean, my_days date[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.group_id, g.name, a.kind, a.title, a.details, a.book, a.chapter, a.verse_start, a.verse_end,
         a.mode, a.starts_on, a.days, a.status,
         case when a.created_by is null or public.is_blocked_between(auth.uid(), a.created_by) then null else p.name end,
         coalesce(a.created_by = auth.uid(), false),
         c.people, c.people_done, me.user_id is not null, coalesce(me.done_days, '{}')
  from public.group_activities a
  join public.reading_groups g on g.id = a.group_id
  left join public.profiles p on p.user_id = a.created_by
  left join public.group_activity_members me on me.activity_id = a.id and me.user_id = auth.uid()
  cross join lateral (
    select count(*) as people,
           count(*) filter (where case when a.mode = 'once' then cardinality(am.done_days) > 0 else p_today = any (am.done_days) end) as people_done
    from public.group_activity_members am
    join public.reading_group_members gm on gm.group_id = a.group_id and gm.user_id = am.user_id and gm.status = 'joined'
    where am.activity_id = a.id
  ) c
  where public.is_group_member(a.group_id)
    and case when p_group_id is null
      then me.user_id is not null and a.status = 'published' and p_today >= a.starts_on and p_today < a.starts_on + a.days
      else a.group_id = p_group_id
        and (a.status = 'published' or a.created_by = auth.uid() or public.is_group_moderator(a.group_id))
    end
  order by a.starts_on desc, a.created_at desc
  limit 60;
$$;
revoke all on function public.get_group_activities(uuid, date) from public, anon;
grant execute on function public.get_group_activities(uuid, date) to authenticated;

-- Quem modera publica na hora; membro deixa a sugestão esperando.
create or replace function public.suggest_group_activity(
  p_group_id uuid, p_kind text, p_title text, p_details text,
  p_book text, p_chapter integer, p_verse_start integer, p_verse_end integer,
  p_mode text, p_starts_on date, p_days integer, p_today date
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_today date := private.device_day(p_today);
  v_mod boolean;
  v_id uuid;
begin
  if v_me is null or not public.is_group_member(p_group_id) then
    raise exception 'Só quem é do grupo pode sugerir um desafio.';
  end if;
  if public.is_group_silenced(p_group_id) then
    raise exception 'Você não pode publicar neste grupo agora.';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'O desafio precisa de um nome.';
  end if;
  if p_starts_on is null or p_starts_on < v_today or p_starts_on > v_today + 180 then
    raise exception 'O desafio começa de hoje até daqui a seis meses.';
  end if;

  v_mod := public.is_group_moderator(p_group_id);
  if v_mod then
    perform private.check_group_activity_slots(p_group_id, v_today);
  elsif (select count(*) from public.group_activities
      where group_id = p_group_id and created_by = v_me and status = 'pending') >= 3 then
    raise exception 'too_many_pending';
  end if;

  insert into public.group_activities (
    group_id, created_by, kind, title, details, book, chapter, verse_start, verse_end, mode, starts_on, days, status, published_at
  ) values (
    p_group_id, v_me, p_kind, left(trim(p_title), 80), nullif(left(trim(coalesce(p_details, '')), 500), ''),
    case when p_kind = 'verse' then p_book end, case when p_kind = 'verse' then p_chapter end,
    case when p_kind = 'verse' then p_verse_start end, case when p_kind = 'verse' then p_verse_end end,
    p_mode, p_starts_on, p_days,
    case when v_mod then 'published' else 'pending' end, case when v_mod then now() end
  )
  returning group_activities.id into v_id;

  perform private.notify_group_activity(v_id, v_me);
  return case when v_mod then 'published' else 'pending' end;
end;
$$;
revoke all on function public.suggest_group_activity(uuid, text, text, text, text, integer, integer, integer, text, date, integer, date) from public, anon;
grant execute on function public.suggest_group_activity(uuid, text, text, text, text, integer, integer, integer, text, date, integer, date) to authenticated;

-- Aprovar a sugestão de um membro. Se a data de início já passou, o desafio
-- começa hoje, com a duração inteira.
create or replace function public.publish_group_activity(p_activity_id uuid, p_today date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group uuid;
  v_today date := private.device_day(p_today);
begin
  select group_id into v_group from public.group_activities where id = p_activity_id;
  if v_group is null or not public.is_group_moderator(v_group) then
    raise exception 'Só um moderador pode publicar um desafio no grupo.';
  end if;
  perform private.check_group_activity_slots(v_group, v_today);
  update public.group_activities
  set status = 'published', published_at = now(), starts_on = greatest(starts_on, v_today)
  where id = p_activity_id and status = 'pending';
  if found then perform private.notify_group_activity(p_activity_id, auth.uid()); end if;
end;
$$;
revoke all on function public.publish_group_activity(uuid, date) from public, anon;
grant execute on function public.publish_group_activity(uuid, date) to authenticated;

-- Tirar do grupo: quem modera, ou quem sugeriu enquanto ainda espera.
create or replace function public.remove_group_activity(p_activity_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.group_activities;
begin
  select * into v from public.group_activities where id = p_activity_id;
  if v.id is null then return; end if;
  if not (public.is_group_moderator(v.group_id)
      or (v.created_by is not distinct from auth.uid() and v.status = 'pending' and public.is_group_member(v.group_id))) then
    raise exception 'Você não pode tirar este desafio do grupo.';
  end if;
  delete from public.group_activities where id = p_activity_id;
end;
$$;
revoke all on function public.remove_group_activity(uuid) from public, anon;
grant execute on function public.remove_group_activity(uuid) to authenticated;

-- Participar, ou deixar de participar (as marcas da pessoa somem).
create or replace function public.join_group_activity(p_activity_id uuid, p_join boolean, p_today date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce(p_join, false) then
    delete from public.group_activity_members where activity_id = p_activity_id and user_id = auth.uid();
    return;
  end if;
  insert into public.group_activity_members (activity_id, user_id)
  select a.id, auth.uid() from public.group_activities a
  where a.id = p_activity_id and a.status = 'published' and public.is_group_member(a.group_id)
    and private.device_day(p_today) < a.starts_on + a.days
  on conflict do nothing;
end;
$$;
revoke all on function public.join_group_activity(uuid, boolean, date) from public, anon;
grant execute on function public.join_group_activity(uuid, boolean, date) to authenticated;

-- Marcar (ou desmarcar) o dia de hoje. No 'once', fica guardado só o dia em
-- que a pessoa fez. Só marca quem participa, dentro do período.
create or replace function public.mark_group_activity(p_activity_id uuid, p_today date, p_done boolean)
returns date[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.group_activities;
  v_today date := private.device_day(p_today);
  v_days date[];
begin
  select * into v from public.group_activities where id = p_activity_id and status = 'published';
  if v.id is null or not public.is_group_member(v.group_id) then
    raise exception 'Este desafio não está mais no grupo.';
  end if;
  if v_today < v.starts_on or v_today >= v.starts_on + v.days then
    raise exception 'activity_not_running';
  end if;
  update public.group_activity_members m
  set done_days = case
    when v.mode = 'once' then case when p_done then case when cardinality(m.done_days) > 0 then m.done_days else array[v_today] end else '{}'::date[] end
    when p_done then (select array_agg(distinct d order by d) from unnest(m.done_days || v_today) d)
    else array_remove(m.done_days, v_today)
  end
  where m.activity_id = p_activity_id and m.user_id = auth.uid()
  returning m.done_days into v_days;
  if not found then raise exception 'not_joined'; end if;
  return v_days;
end;
$$;
revoke all on function public.mark_group_activity(uuid, date, boolean) from public, anon;
grant execute on function public.mark_group_activity(uuid, date, boolean) to authenticated;
