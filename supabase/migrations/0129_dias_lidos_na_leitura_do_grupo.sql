-- 0129 — "Lendo hoje" no painel do moderador (varredura de 2026-12-29).
--
-- O painel contava só o plano de grupo antigo (0087): com a leitura do
-- grupo de hoje (0117/0121) ele dizia "0 de N" e "ainda não leu" para quem
-- lia todo dia. A leitura do grupo não guardava em que dia cada capítulo
-- entrou; passa a guardar, por 14 dias.
--
-- 1) group_reading_goal_progress.day_log: {"AAAA-MM-DD": ["Livro:cap"]}
--    (dia de Brasília). Só add_/remove_group_goal_progress escrevem nela; a
--    pessoa vê a própria linha (RLS da 0121) e ela vai na exportação dos
--    dados e some com a conta, como o resto da linha.
-- 2) add_group_goal_progress (0121) anota o dia; remove_ (0122) desfaz.
-- 3) get_group_reading_pulse, nova: quantas pessoas leem com o grupo, quantas
--    leram hoje e a soma dos dias lidos na semana. Só para o moderador e só
--    os totais: a tela dele promete que não dá para ver quais capítulos nem
--    quando cada um leu, e continua assim.
--
-- Para o app: sem a 0129 o painel mostra "Em dia" no lugar de "Lendo hoje".
-- A contagem dos dias começa quando a migration é aplicada.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente. Precisa da 0121 e da 0122.

-- ── 1) O dia de cada capítulo ───────────────────────────────────────────
alter table public.group_reading_goal_progress
  add column if not exists day_log jsonb not null default '{}'::jsonb;

-- ── 2) Somar e desfazer ─────────────────────────────────────────────────
create or replace function public.add_group_goal_progress(p_group_id uuid, p_keys text[])
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_scope text;
  v_books text[];
  v_ends date;
  v_new text[];
  v_result text[];
  v_today text := to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM-DD');
  v_first text := to_char((now() at time zone 'America/Sao_Paulo')::date - 13, 'YYYY-MM-DD');
  v_added text[];
begin
  if v_user is null then
    raise exception 'Você precisa estar logado.';
  end if;
  if not public.is_group_member(p_group_id) then
    raise exception 'Só quem é do grupo registra leitura nele.';
  end if;

  select g.scope, public.group_goal_book_list(g.scope, g.books), g.ends_on into v_scope, v_books, v_ends
    from public.group_reading_goals g
    where g.group_id = p_group_id;

  select coalesce(pr.completed_keys, '{}') into v_result
    from public.group_reading_goal_progress pr
    where pr.group_id = p_group_id and pr.user_id = v_user;
  v_result := coalesce(v_result, '{}');

  -- Sem leitura no grupo, ou terminada (um dia de folga para os fusos):
  -- nada muda.
  if v_scope is null or current_date > v_ends + 1 then
    return v_result;
  end if;

  select coalesce(array_agg(distinct n), '{}') into v_new
  from unnest((coalesce(p_keys, '{}'::text[]))[1:1500]) as n
  where n ~ '^.+:[1-9][0-9]{0,2}$'
    and (v_scope = 'bible' or regexp_replace(n, ':[0-9]+$', '') = any (v_books))
    and substring(n from ':([0-9]+)$')::integer <= coalesce(public.bible_chapter_count(regexp_replace(n, ':[0-9]+$', '')), 0);

  if cardinality(v_new) = 0 then
    return v_result;
  end if;

  -- Só o que entra agora na lista é leitura de hoje.
  select coalesce(array_agg(n), '{}') into v_added
  from unnest(v_new) as n
  where not (n = any (v_result));

  insert into public.group_reading_goal_progress as pr (group_id, user_id, completed_keys, day_log, updated_at)
  values (p_group_id, v_user, v_new, jsonb_build_object(v_today, to_jsonb(v_new)), now())
  on conflict (group_id, user_id) do update
    set completed_keys = (select coalesce(array_agg(distinct k), '{}') from unnest(pr.completed_keys || excluded.completed_keys) as k),
        day_log = case when cardinality(v_added) = 0 then pr.day_log else (
          select coalesce(jsonb_object_agg(d.key, d.value), '{}'::jsonb)
          from jsonb_each(pr.day_log) as d
          where d.key >= v_first and d.key <> v_today
        ) || jsonb_build_object(v_today, coalesce(pr.day_log -> v_today, '[]'::jsonb) || to_jsonb(v_added)) end,
        updated_at = now()
  returning pr.completed_keys into v_result;

  return v_result;
end;
$$;

revoke all on function public.add_group_goal_progress(uuid, text[]) from public, anon;
grant execute on function public.add_group_goal_progress(uuid, text[]) to authenticated;

create or replace function public.remove_group_goal_progress(p_group_id uuid, p_keys text[])
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_result text[];
begin
  if v_user is null then
    raise exception 'Você precisa estar logado.';
  end if;

  update public.group_reading_goal_progress as pr
    set completed_keys = (
          select coalesce(array_agg(k), '{}')
          from unnest(pr.completed_keys) as k
          where not (k = any ((coalesce(p_keys, '{}'::text[]))[1:1500]))
        ),
        -- O dia que ficou sem nenhum capítulo deixa de contar como lido.
        day_log = (
          select coalesce(jsonb_object_agg(x.dia, x.chaves), '{}'::jsonb)
          from (
            select d.key as dia, jsonb_agg(c.chave) as chaves
            from jsonb_each(pr.day_log) as d
            cross join lateral jsonb_array_elements_text(d.value) as c(chave)
            where not (c.chave = any ((coalesce(p_keys, '{}'::text[]))[1:1500]))
            group by d.key
          ) x
        ),
        updated_at = now()
    where pr.group_id = p_group_id and pr.user_id = v_user
    returning pr.completed_keys into v_result;

  return coalesce(v_result, '{}');
end;
$$;

revoke all on function public.remove_group_goal_progress(uuid, text[]) from public, anon;
grant execute on function public.remove_group_goal_progress(uuid, text[]) to authenticated;

-- ── 3) O painel: quantos leram hoje e na semana ─────────────────────────
create or replace function public.get_group_reading_pulse(target_group_id uuid)
returns table(following integer, read_today integer, week_days integer)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today text := to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM-DD');
  v_first text := to_char((now() at time zone 'America/Sao_Paulo')::date - 6, 'YYYY-MM-DD');
begin
  if not public.is_group_moderator(target_group_id) then
    raise exception 'Só um moderador pode ver o progresso do grupo na meta.';
  end if;

  if not exists (select 1 from public.group_reading_goals g where g.group_id = target_group_id) then
    return;  -- grupo sem leitura: nenhuma linha
  end if;

  return query
  select
    count(*)::integer,
    (count(*) filter (where x.log ? v_today))::integer,
    coalesce(sum((select count(*) from jsonb_object_keys(x.log) as d where d between v_first and v_today)), 0)::integer
  from (
    select coalesce(pr.day_log, '{}'::jsonb) as log
    from public.reading_group_members m
    left join public.user_data d on d.user_id = m.user_id
    left join public.group_reading_goal_progress pr on pr.group_id = m.group_id and pr.user_id = m.user_id
    where m.group_id = target_group_id and m.status = 'joined'
      -- As mesmas pessoas do painel (0125): quem respondeu que lê com o grupo.
      and (coalesce(d.group_reading ->> 'groupId' = target_group_id::text, false)
        or coalesce((d.group_reading_prefs -> target_group_id::text ->> 'separate') = 'true', false))
  ) x;
end;
$$;

revoke all on function public.get_group_reading_pulse(uuid) from public, anon;
grant execute on function public.get_group_reading_pulse(uuid) to authenticated;
