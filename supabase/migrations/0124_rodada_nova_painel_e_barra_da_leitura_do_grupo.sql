-- 0124 — Leitura do grupo: rodada nova, painel do moderador e a barra
-- "X de Y já leram".
--
--   1) set_group_reading_goal: mudar a DATA DE INÍCIO é começar uma rodada
--      nova — o progresso de todos na leitura do grupo volta a zero. Antes,
--      quem tinha terminado a leitura anterior começava a nova já como
--      "concluída". Mudar só a data final (dar mais prazo) ou os livros
--      mantém o progresso.
--
--   2) get_group_goal_progress (painel do moderador): conta só quem
--      respondeu que lê a leitura do grupo — no plano ("Ler com o grupo",
--      user_data.group_reading) ou separada do plano ("Manter separado",
--      user_data.group_reading_prefs, 0122). Quem nunca respondeu aparece
--      como "não lê com o grupo", sem número — não cai na lista de
--      atrasados por um capítulo lido uma vez.
--
--   3) group_chapter_room_stats: num grupo com leitura, "já leram" conta
--      quem leu o capítulo NA leitura do grupo (group_reading_goal_progress,
--      0121), não a marcação pessoal de qualquer época. Grupo sem leitura:
--      como antes.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente. Precisa da 0121 e da 0122.

-- ── 1) Rodada nova ao mudar o início ────────────────────────────────────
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
  if p_starts_on < current_date - 366 then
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

  select g.starts_on into old_start from public.group_reading_goals g where g.group_id = p_group_id for update;

  insert into public.group_reading_goals (group_id, scope, books, starts_on, ends_on, set_by, updated_at)
  values (p_group_id, p_scope, clean_books, p_starts_on, p_ends_on, auth.uid(), now())
  on conflict (group_id) do update
    set scope = excluded.scope, books = excluded.books, starts_on = excluded.starts_on,
        ends_on = excluded.ends_on, set_by = excluded.set_by, updated_at = now();

  -- Início diferente = rodada nova: todos começam do zero.
  if old_start is not null and old_start <> p_starts_on then
    delete from public.group_reading_goal_progress where group_id = p_group_id;
  end if;
end;
$$;

revoke all on function public.set_group_reading_goal(uuid, text, text[], date, date) from public, anon;
grant execute on function public.set_group_reading_goal(uuid, text, text[], date, date) to authenticated;

-- ── 2) Painel: só quem lê com o grupo ───────────────────────────────────
create or replace function public.get_group_goal_progress(target_group_id uuid)
returns table(member_user_id uuid, member_name text, member_role text, is_me boolean, following boolean, chapters_done integer)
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
  select x.user_id, x.name, x.role, (x.user_id = auth.uid()), x.chose, case when x.chose then x.done end
  from (
    select
      m.user_id, p.name, m.role,
      (coalesce(d.group_reading ->> 'groupId' = target_group_id::text, false)
        or coalesce((d.group_reading_prefs -> target_group_id::text ->> 'separate') = 'true', false)) as chose,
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

-- ── 3) "X de Y já leram" pela leitura do grupo ──────────────────────────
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
      -- Capítulo de um livro da leitura do grupo: conta a leitura do grupo.
      -- Fora dela (a sala de outro capítulo), a marcação de cada um.
      when exists (select 1 from public.group_reading_goals g
                    where g.group_id = target_group_id
                      and (g.scope = 'bible' or target_book = any (public.group_goal_book_list(g.scope, g.books)))) then
        (select count(*)::int from public.reading_group_members m
          join public.group_reading_goal_progress pr on pr.group_id = m.group_id and pr.user_id = m.user_id
          where m.group_id = target_group_id and m.status = 'joined'
            and pr.completed_keys @> array[target_book || ':' || target_chapter::text])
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
