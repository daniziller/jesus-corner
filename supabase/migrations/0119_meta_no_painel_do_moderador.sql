-- 0119 — O moderador vê o progresso do grupo na meta de leitura
-- (2026-12-20, pedido dela: "o painel do moderador conhecer a meta").
--
-- "Quem está lendo" (painel do grupo) só sabia do plano do grupo. Com a
-- meta de leitura (0117), o moderador não tinha como ver quem está em dia.
--
-- get_group_goal_progress(grupo): só o moderador do grupo chama. Devolve,
-- por membro, se ele escolheu "Ler com o grupo" e — SÓ para quem escolheu —
-- quantos capítulos dos livros da meta já leu. De quem não segue a meta o
-- número vem nulo: essa pessoa não optou por nada. Não devolve quais
-- capítulos, nem datas. Capítulos que a pessoa marcou para "ler mesmo
-- assim" (reading_plan_position.reread) não contam, como no plano dela.
--
-- group_goal_book_list(escopo, livros): os livros da meta. Para 'bible',
-- 'ot' e 'nt' a tabela guarda a lista vazia (o app monta); aqui a lista é a
-- mesma de src/groups/groupGoalMath.js (scripts/test-meta-no-painel.mjs
-- confere que as duas batem). Não lê dado de ninguém.
--
-- Para o app: sem a 0119, "Quem está lendo" continua como antes.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

create or replace function public.group_goal_book_list(p_scope text, p_books text[])
returns text[]
language sql
immutable
set search_path = public
as $$
  select case p_scope
    when 'ot' then array[
    'Gênesis', 'Êxodo', 'Levítico', 'Números', 'Deuteronômio', 'Josué', 'Juízes', 'Rute',
    '1 Samuel', '2 Samuel', '1 Reis', '2 Reis', '1 Crônicas', '2 Crônicas', 'Esdras',
    'Neemias', 'Ester', 'Jó', 'Salmos', 'Provérbios', 'Eclesiastes', 'Cântico dos Cânticos',
    'Isaías', 'Jeremias', 'Lamentações', 'Ezequiel', 'Daniel', 'Oseias', 'Joel', 'Amós',
    'Obadias', 'Jonas', 'Miquéias', 'Naum', 'Habacuque', 'Sofonias', 'Ageu', 'Zacarias',
    'Malaquias'
    ]
    when 'nt' then array[
    'Mateus', 'Marcos', 'Lucas', 'João', 'Atos', 'Romanos', '1 Coríntios', '2 Coríntios',
    'Gálatas', 'Efésios', 'Filipenses', 'Colossenses', '1 Tessalonicenses',
    '2 Tessalonicenses', '1 Timóteo', '2 Timóteo', 'Tito', 'Filemon', 'Hebreus', 'Tiago',
    '1 Pedro', '2 Pedro', '1 João', '2 João', '3 João', 'Judas', 'Apocalipse'
    ]
    when 'books' then coalesce(p_books, '{}')
    else null  -- 'bible': todos os livros
  end;
$$;

revoke all on function public.group_goal_book_list(text, text[]) from public, anon;
grant execute on function public.group_goal_book_list(text, text[]) to authenticated;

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
    m.user_id,
    p.name,
    m.role,
    (m.user_id = auth.uid()),
    coalesce(d.group_reading ->> 'groupId' = target_group_id::text, false),
    case when d.group_reading ->> 'groupId' = target_group_id::text then (
      select count(distinct k)::integer
      from unnest(d.completed_keys) as k
      where k ~ '^.+:[0-9]+$'
        and (v_scope = 'bible' or regexp_replace(k, ':[0-9]+$', '') = any (v_books))
        -- coalesce: sem posição gravada a comparação dá nulo, e nulo
        -- tiraria o capítulo da conta.
        and not coalesce(
          jsonb_typeof(d.reading_plan_position -> 'reread') = 'array'
          and d.reading_plan_position -> 'reread' ? k,
          false
        )
    ) end
  from public.reading_group_members m
  join public.profiles p on p.user_id = m.user_id
  left join public.user_data d on d.user_id = m.user_id
  where m.group_id = target_group_id and m.status = 'joined'
  order by p.name;
end;
$$;

revoke all on function public.get_group_goal_progress(uuid) from public, anon;
grant execute on function public.get_group_goal_progress(uuid) to authenticated;
