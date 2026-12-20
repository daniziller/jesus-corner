-- Meta de leitura do grupo e grupos grandes (2026-12-20, pedido da dona
-- do app para o novo build: "no desafio dos grupos, poder colocar uma data
-- para terminar a leitura da Bíblia; o moderador define a meta e o que será
-- lido; na leitura, escolher entre ler sozinho ou em grupo; ver se o grupo
-- pode ter mais de 300 pessoas").
--
-- 1) group_reading_goals — a meta do grupo, uma por grupo: o que ler (a
--    Bíblia inteira, o Antigo ou o Novo Testamento, ou livros escolhidos) e
--    de quando a quando. Todos os membros leem; só o moderador define ou
--    tira, pelas funções set_group_reading_goal/clear_group_reading_goal
--    (o app não grava direto na tabela). A lista de livros de 'bible',
--    'ot' e 'nt' é montada no app (src/groups/groupGoalMath.js); no banco
--    fica vazia nesses casos.
--
-- 2) user_data.group_reading — quando a pessoa escolhe "Ler com o grupo"
--    em Ajustar meu plano: { groupId, saved: { mode, customOrder } } — o
--    grupo cuja meta ela segue e como estava o plano dela antes, para
--    voltar a "Ler sozinho" sem perder nada. Nulo = lê sozinha. É dado da
--    própria linha da pessoa (mesma RLS de user_data; sai na exportação e
--    some com a conta junto com a linha).
--
-- 3) Grupos grandes (não há limite de membros; o maior hoje tem 7, mas o
--    pedido é aguentar 300+):
--    - group_member_counts: a contagem de membros por grupo feita no banco
--      (o app baixava uma linha por membro e contava; acima de 1000 linhas
--      o PostgREST corta e a contagem saía errada).
--    - get_challenge_board: o placar do desafio de livros com o número de
--      capítulos de cada um, sem baixar a lista de capítulos de todo mundo
--      (300 pessoas × até 1189 capítulos eram megabytes). Os capítulos só
--      vêm na linha de quem pergunta (para "seu próximo capítulo").
--    - get_group_comments: devolve as 300 mensagens mais recentes do mural
--      (antes, todas), na mesma ordem e com a mesma assinatura.
--    - send_group_encouragement: mensagem até 1000 caracteres, até 2000
--      destinatários por envio, gravada de uma vez em vez de uma por uma.
--
-- Para o app: tudo o que já existia continua com a mesma assinatura, então
-- esta migration pode (e deve) ser aplicada ANTES do deploy do código novo,
-- que chama as funções novas.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

-- ── 1) Meta de leitura do grupo ────────────────────────────────────────

create table if not exists public.group_reading_goals (
  group_id uuid primary key references public.reading_groups(id) on delete cascade,
  scope text not null check (scope in ('bible', 'ot', 'nt', 'books')),
  books text[] not null default '{}',
  starts_on date not null,
  ends_on date not null,
  set_by uuid references public.profiles(user_id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint group_reading_goals_dates check (ends_on > starts_on and ends_on <= starts_on + 3660),
  constraint group_reading_goals_books check (
    (scope = 'books' and cardinality(books) between 1 and 66)
    or (scope <> 'books' and cardinality(books) = 0)
  )
);

create index if not exists group_reading_goals_set_by_idx on public.group_reading_goals (set_by);

alter table public.group_reading_goals enable row level security;

-- Os membros do grupo veem a meta. Ninguém grava direto: só as funções
-- abaixo, que conferem se quem chama é moderador.
drop policy if exists "membros veem a meta do grupo" on public.group_reading_goals;
create policy "membros veem a meta do grupo" on public.group_reading_goals
  for select to authenticated
  using (public.is_group_member(group_id));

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
    -- Sem repetir livro, sem nome vazio ou comprido demais, na ordem dada.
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
end;
$$;

create or replace function public.clear_group_reading_goal(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_group_moderator(p_group_id) then
    raise exception 'Só um moderador pode tirar a meta do grupo.';
  end if;
  delete from public.group_reading_goals where group_id = p_group_id;
end;
$$;

revoke execute on function public.set_group_reading_goal(uuid, text, text[], date, date) from public, anon;
revoke execute on function public.clear_group_reading_goal(uuid) from public, anon;
grant execute on function public.set_group_reading_goal(uuid, text, text[], date, date) to authenticated;
grant execute on function public.clear_group_reading_goal(uuid) to authenticated;

-- ── 2) "Ler com o grupo" na linha da pessoa ─────────────────────────────

alter table public.user_data
  add column if not exists group_reading jsonb;

alter table public.user_data
  drop constraint if exists user_data_group_reading_shape;
alter table public.user_data
  add constraint user_data_group_reading_shape
  check (group_reading is null or (jsonb_typeof(group_reading) = 'object' and pg_column_size(group_reading) <= 8192));

-- ── 3) Grupos grandes ───────────────────────────────────────────────────

-- Contagem de membros por grupo. SECURITY INVOKER: vale a mesma RLS de
-- reading_group_members que a consulta antiga do app já usava — só conta
-- grupos que a pessoa pode ver. No máximo 200 grupos por chamada.
create or replace function public.group_member_counts(p_group_ids uuid[])
returns table (group_id uuid, members integer)
language sql
stable
security invoker
set search_path = public
as $$
  select m.group_id, count(*)::int
  from public.reading_group_members m
  where m.status = 'joined'
    and m.group_id = any ((coalesce(p_group_ids, '{}'))[1:200])
  group by m.group_id;
$$;

revoke execute on function public.group_member_counts(uuid[]) from public, anon;
grant execute on function public.group_member_counts(uuid[]) to authenticated;

-- Placar do desafio de livros: quantos capítulos cada participante leu.
-- Mesma regra de quem vê que a policy "placar visivel pro grupo todo"
-- (membro do grupo do desafio); a lista de capítulos só da própria linha.
create or replace function public.get_challenge_board(p_challenge_id uuid)
returns table (user_id uuid, name text, done integer, joined_at timestamptz, completed_keys text[])
language sql
stable
security definer
set search_path = public
as $$
  select
    pr.user_id,
    p.name,
    cardinality(pr.completed_keys),
    pr.joined_at,
    case when pr.user_id = auth.uid() then pr.completed_keys else null end
  from public.reading_challenge_progress pr
  join public.reading_challenges c on c.id = pr.challenge_id
  left join public.profiles p on p.user_id = pr.user_id
  where pr.challenge_id = p_challenge_id
    and public.is_group_member(c.group_id);
$$;

revoke execute on function public.get_challenge_board(uuid) from public, anon;
grant execute on function public.get_challenge_board(uuid) to authenticated;

-- Mural: as 300 mensagens mais recentes, em ordem de data (como antes).
create or replace function public.get_group_comments(target_group_id uuid)
returns table(id uuid, user_id uuid, author_name text, anonymous boolean, body text, created_at timestamp with time zone, pinned boolean, pinned_at timestamp with time zone, like_count integer, liked_by_me boolean, is_mine boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
  select * from (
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
    order by c.created_at desc
    limit 300
  ) recentes
  order by recentes.created_at asc;
$function$;

-- Mensagem do moderador para membros: com limite de tamanho e de
-- destinatários, gravada de uma vez.
create or replace function public.send_group_encouragement(target_group_id uuid, target_user_ids uuid[], p_message text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  gname text;
begin
  if not public.is_group_moderator(target_group_id) then
    raise exception 'Só um moderador pode escrever pros membros do grupo.';
  end if;
  if coalesce(trim(p_message), '') = '' then
    raise exception 'Escreva uma mensagem.';
  end if;
  if char_length(p_message) > 1000 then
    raise exception 'A mensagem pode ter até 1000 caracteres.';
  end if;
  if cardinality(coalesce(target_user_ids, '{}')) > 2000 then
    raise exception 'Escolha até 2000 pessoas por mensagem.';
  end if;

  select name into gname from public.reading_groups where id = target_group_id;

  insert into public.notifications (user_id, type, title, body)
  select uid, 'group_encouragement',
         case when public.user_lang(uid) = 'en'
           then 'Message from ' || coalesce(gname, 'your group')
           else 'Mensagem de ' || coalesce(gname, 'seu grupo')
         end,
         p_message
  from (select distinct unnest(coalesce(target_user_ids, '{}')) as uid) alvo
  where public.is_group_member(target_group_id, uid)
    and not public.is_blocked_between(auth.uid(), uid);
end;
$function$;
