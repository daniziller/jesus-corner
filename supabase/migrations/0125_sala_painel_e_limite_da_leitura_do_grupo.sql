-- 0125 — Leitura do grupo: sala do capítulo, painel e meta antiga.
--
--   1) has_read_chapter(grupo, livro, cap): leu o capítulo na Bíblia da
--      pessoa OU na leitura daquele grupo (group_reading_goal_progress,
--      0121). A sala do capítulo e as Mensagens passam a abrir também para
--      quem marcou o capítulo no Desafio do grupo — antes a barra "X de Y
--      já leram" contava essa pessoa e a sala continuava trancada para ela.
--
--   2) set_group_reading_goal: o limite "o início pode ser no máximo um
--      ano atrás" só vale quando o início muda (ou a meta é nova). Antes,
--      uma meta de dois anos não podia ganhar mais prazo nem livro depois
--      do primeiro ano sem mudar o início — o que zera todo mundo (0124).
--
--   3) get_group_goal_progress devolve também o dia de entrada no grupo e
--      os dias da semana em que cada um lê a leitura do grupo (os dias da
--      leitura separada, ou os dias de leitura do plano de quem lê com o
--      grupo no plano). O painel conta o esperado de cada um nos dias
--      dele, como a tela da pessoa — e sem a busca à parte das entradas,
--      que parava em 1000 pessoas.
--
--   4) group_chapter_room_stats: "já leram" conta só quem respondeu que
--      lê a leitura do grupo (no plano ou separada), as mesmas pessoas do
--      painel.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente. Precisa da
-- 0121, da 0122 e da 0124.

-- ── 1) Leu o capítulo: na Bíblia ou na leitura do grupo ────────────────
create or replace function public.has_read_chapter(target_group_id uuid, target_book text, target_chapter integer)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_completed_chapter(target_book, target_chapter)
    or exists (
      select 1 from public.group_reading_goal_progress pr
      where pr.group_id = target_group_id and pr.user_id = auth.uid()
        and pr.completed_keys @> array[target_book || ':' || target_chapter::text]
    );
$$;

revoke all on function public.has_read_chapter(uuid, text, integer) from public, anon;
grant execute on function public.has_read_chapter(uuid, text, integer) to authenticated;

drop policy if exists "sala aberta so pra quem leu" on public.group_chapter_posts;
create policy "sala aberta so pra quem leu" on public.group_chapter_posts
  for select using (public.is_group_member(group_id) and public.has_read_chapter(group_id, book, chapter));

drop policy if exists "quem leu responde" on public.group_chapter_posts;
create policy "quem leu responde" on public.group_chapter_posts
  for insert with check (
    (select auth.uid()) = user_id and public.is_group_member(group_id)
    and public.has_read_chapter(group_id, book, chapter) and not public.is_group_silenced(group_id)
  );

create or replace function public.get_chapter_room_posts(target_group_id uuid, target_book text, target_chapter integer)
returns table(id uuid, user_id uuid, author_name text, anonymous boolean, body text, quote_text text, quote_ref text, created_at timestamptz, amen_count integer, amen_by_me boolean, is_mine boolean)
language sql
stable
security definer
set search_path = public
as $$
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
    and public.has_read_chapter(target_group_id, target_book, target_chapter)
    and not public.is_blocked_between(auth.uid(), cp.user_id)
  order by cp.created_at desc;
$$;

revoke all on function public.get_chapter_room_posts(uuid, text, integer) from public, anon;
grant execute on function public.get_chapter_room_posts(uuid, text, integer) to authenticated;

create or replace function public.get_group_messages(max_n integer default 100)
returns table(id uuid, kind text, group_id uuid, group_name text, author_id uuid, author_name text, author_avatar_url text, body text, context_book text, context_chapter integer, created_at timestamptz, is_read boolean, locked boolean)
language sql
stable
security definer
set search_path = public
as $$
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
      case when public.has_read_chapter(p.group_id, p.book, p.chapter) then p.body else null end as body,
      p.book as context_book, p.chapter as context_chapter,
      p.created_at,
      not public.has_read_chapter(p.group_id, p.book, p.chapter) as locked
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
  limit least(greatest(coalesce(max_n, 100), 1), 200);
$$;

revoke all on function public.get_group_messages(integer) from public, anon;
grant execute on function public.get_group_messages(integer) to authenticated;

-- ── 2) Meta antiga: o limite de um ano só quando o início muda ─────────
create or replace function public.set_group_reading_goal(
  p_group_id uuid, p_scope text, p_books text[], p_starts_on date, p_ends_on date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_books text[];
  old_start date;
begin
  if not public.is_group_moderator(p_group_id) then
    raise exception 'Só um moderador pode definir a meta do grupo.';
  end if;
  if p_scope is null or p_scope not in ('bible', 'ot', 'nt', 'books') then
    raise exception 'Escolha o que o grupo vai ler.';
  end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on <= p_starts_on then
    raise exception 'A data para terminar tem de ser depois do início.';
  end if;
  if p_ends_on > p_starts_on + 3660 then
    raise exception 'A meta pode durar no máximo dez anos.';
  end if;

  select g.starts_on into old_start from public.group_reading_goals g where g.group_id = p_group_id for update;

  if (old_start is null or old_start <> p_starts_on) and p_starts_on < current_date - 366 then
    raise exception 'O início pode ser no máximo um ano atrás.';
  end if;

  if p_scope = 'books' then
    select coalesce(array_agg(b order by first_pos), '{}') into clean_books
    from (
      select trim(b) as b, min(pos) as first_pos
      from unnest(coalesce(p_books, '{}')) with ordinality as u(b, pos)
      where trim(b) <> '' and char_length(trim(b)) <= 40
      group by trim(b)
    ) x;
    if cardinality(clean_books) < 1 or cardinality(clean_books) > 66 then
      raise exception 'Escolha de 1 a 66 livros.';
    end if;
  else
    clean_books := '{}';
  end if;

  insert into public.group_reading_goals (group_id, scope, books, starts_on, ends_on, set_by, updated_at)
  values (p_group_id, p_scope, clean_books, p_starts_on, p_ends_on, auth.uid(), now())
  on conflict (group_id) do update
    set scope = excluded.scope, books = excluded.books, starts_on = excluded.starts_on,
        ends_on = excluded.ends_on, set_by = excluded.set_by, updated_at = now();

  -- Início diferente = rodada nova: todos começam do zero (0124).
  if old_start is not null and old_start <> p_starts_on then
    delete from public.group_reading_goal_progress where group_id = p_group_id;
  end if;
end;
$$;

revoke all on function public.set_group_reading_goal(uuid, text, text[], date, date) from public, anon;
grant execute on function public.set_group_reading_goal(uuid, text, text[], date, date) to authenticated;

-- ── 3) Painel: entrada e dias de cada um ───────────────────────────────
-- O retorno ganha colunas: a função antiga sai antes.
drop function if exists public.get_group_goal_progress(uuid);
create function public.get_group_goal_progress(target_group_id uuid)
returns table(member_user_id uuid, member_name text, member_role text, is_me boolean, following boolean, chapters_done integer, joined_at timestamptz, reading_days jsonb)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_scope text;
  v_books text[];
begin
  if not public.is_group_moderator(target_group_id) then
    raise exception 'Só um moderador pode ver o progresso do grupo na meta.';
  end if;

  select g.scope, public.group_goal_book_list(g.scope, g.books) into v_scope, v_books
    from public.group_reading_goals g
    where g.group_id = target_group_id;
  if v_scope is null then
    return;
  end if;

  return query
  select x.user_id, x.name, x.role, (x.user_id = auth.uid()), (x.in_plan or x.separate),
    case when x.in_plan or x.separate then x.done end,
    x.joined_at,
    -- Só de quem lê com o grupo, e só a lista de sete dias (seg..dom).
    case
      when x.separate and jsonb_typeof(x.prefs_days) = 'array' and jsonb_array_length(x.prefs_days) = 7 then x.prefs_days
      when x.in_plan and jsonb_typeof(x.plan_days) = 'array' and jsonb_array_length(x.plan_days) = 7 then x.plan_days
    end
  from (
    select
      m.user_id, p.name, m.role, m.joined_at,
      coalesce(d.group_reading ->> 'groupId' = target_group_id::text, false) as in_plan,
      coalesce((d.group_reading_prefs -> target_group_id::text ->> 'separate') = 'true', false) as separate,
      d.group_reading_prefs -> target_group_id::text -> 'days' as prefs_days,
      d.step_days -> 'reading' as plan_days,
      coalesce((
        select count(distinct k)::integer
        from unnest(pr.completed_keys) as k
        where v_scope = 'bible' or regexp_replace(k, ':[0-9]+$', '') = any (v_books)
      ), 0) as done
    from public.reading_group_members m
    join public.profiles p on p.user_id = m.user_id
    left join public.user_data d on d.user_id = m.user_id
    left join public.group_reading_goal_progress pr on pr.group_id = m.group_id and pr.user_id = m.user_id
    where m.group_id = target_group_id and m.status = 'joined'
  ) x
  order by x.name;
end;
$$;

revoke all on function public.get_group_goal_progress(uuid) from public, anon;
grant execute on function public.get_group_goal_progress(uuid) to authenticated;

-- ── 4) "Já leram": as mesmas pessoas do painel ─────────────────────────
create or replace function public.group_chapter_room_stats(target_group_id uuid, target_book text, target_chapter integer)
returns table(members integer, completed integer, posts integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*)::int from public.reading_group_members m
      where m.group_id = target_group_id and m.status = 'joined'),
    case
      -- Capítulo de um livro da leitura do grupo: quem respondeu que lê a
      -- leitura do grupo e o leu nela. Fora dela, a marcação de cada um.
      when exists (select 1 from public.group_reading_goals g
                    where g.group_id = target_group_id
                      and (g.scope = 'bible' or target_book = any (public.group_goal_book_list(g.scope, g.books)))) then
        (select count(*)::int from public.reading_group_members m
          join public.group_reading_goal_progress pr on pr.group_id = m.group_id and pr.user_id = m.user_id
          left join public.user_data d on d.user_id = m.user_id
          where m.group_id = target_group_id and m.status = 'joined'
            and pr.completed_keys @> array[target_book || ':' || target_chapter::text]
            and (coalesce(d.group_reading ->> 'groupId' = target_group_id::text, false)
              or coalesce((d.group_reading_prefs -> target_group_id::text ->> 'separate') = 'true', false)))
      else
        (select count(*)::int from public.reading_group_members m
          join public.user_data d on d.user_id = m.user_id
          where m.group_id = target_group_id and m.status = 'joined'
            and d.completed_keys @> array[target_book || ':' || target_chapter::text])
    end,
    (select count(*)::int from public.group_chapter_posts p
      where p.group_id = target_group_id and p.book = target_book and p.chapter = target_chapter)
  where public.is_group_member(target_group_id);
$$;

revoke all on function public.group_chapter_room_stats(uuid, text, integer) from public, anon;
grant execute on function public.group_chapter_room_stats(uuid, text, integer) to authenticated;
