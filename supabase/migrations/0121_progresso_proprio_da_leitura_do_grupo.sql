-- 0121 — A leitura do grupo tem progresso próprio
--
-- Até aqui, "quanto da meta do grupo a pessoa já leu" saía dos capítulos
-- marcados como lidos na conta dela (user_data.completed_keys). Quem já
-- tinha lido a Bíblia antes entrava no grupo com tudo "lido" e a divisão
-- por dia dava quase nada. A ideia do grupo é todos passarem pelo texto
-- juntos, no mesmo ritmo: só conta o que a pessoa ler DEPOIS que a leitura
-- do grupo existe — inclusive um capítulo que ela já tinha lido e leu de
-- novo. A marcação pessoal não muda.
--
--   1) group_reading_goal_progress: os capítulos que cada pessoa leu na
--      leitura de cada grupo. Cada um vê só a própria linha; ninguém grava
--      direto.
--   2) add_group_goal_progress(grupo, capítulos): soma capítulos à linha de
--      quem chama. Confere se é membro do grupo, se a leitura não terminou,
--      se o livro faz parte dela e se o capítulo existe.
--   3) get_group_goal_progress (painel do moderador, 0119): passa a contar
--      por esta tabela. "Segue a leitura" quem a escolheu como leitura
--      diária OU já leu algum capítulo dela.
--
-- Trocar a leitura do grupo (livros ou datas) mantém o que já foi lido dos
-- livros que continuam; tirar a leitura apaga o progresso dela.
--
-- Para o app: sem a 0121 o cartão "O que ler em cada dia" parte do zero e
-- nada é gravado (o app ignora a falta da função).
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente. Precisa da 0117,
-- 0119 e 0120.

-- ── 1) A tabela ─────────────────────────────────────────────────────────
create table if not exists public.group_reading_goal_progress (
  group_id uuid not null references public.group_reading_goals(group_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  completed_keys text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index if not exists group_reading_goal_progress_user_idx on public.group_reading_goal_progress (user_id);

alter table public.group_reading_goal_progress enable row level security;

drop policy if exists "cada um ve o proprio progresso na leitura do grupo" on public.group_reading_goal_progress;
create policy "cada um ve o proprio progresso na leitura do grupo" on public.group_reading_goal_progress
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Ninguém grava direto: só a função abaixo.
revoke all on public.group_reading_goal_progress from anon, authenticated;
grant select on public.group_reading_goal_progress to authenticated;

-- ── 2) Somar capítulos lidos ────────────────────────────────────────────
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

  insert into public.group_reading_goal_progress as pr (group_id, user_id, completed_keys, updated_at)
  values (p_group_id, v_user, v_new, now())
  on conflict (group_id, user_id) do update
    set completed_keys = (select coalesce(array_agg(distinct k), '{}') from unnest(pr.completed_keys || excluded.completed_keys) as k),
        updated_at = now()
  returning pr.completed_keys into v_result;

  return v_result;
end;
$$;

revoke all on function public.add_group_goal_progress(uuid, text[]) from public, anon;
grant execute on function public.add_group_goal_progress(uuid, text[]) to authenticated;

-- ── 3) O painel do moderador conta pela leitura do grupo ────────────────
create or replace function public.get_group_goal_progress(target_group_id uuid)
returns table (member_user_id uuid, member_name text, member_role text, is_me boolean, following boolean, chapters_done integer)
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
    return;  -- grupo sem meta: nenhuma linha
  end if;

  return query
  select
    x.user_id, x.name, x.role, (x.user_id = auth.uid()),
    (x.chose or x.done > 0),
    case when x.chose or x.done > 0 then x.done end
  from (
    select
      m.user_id, p.name, m.role,
      coalesce(d.group_reading ->> 'groupId' = target_group_id::text, false) as chose,
      -- Só os capítulos dos livros que a leitura tem HOJE (ela pode ter
      -- mudado depois de a pessoa ler).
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
