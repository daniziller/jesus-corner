-- 0130 — Estudos sugeridos no grupo e aviso de desafio novo (pedido de
-- 2026-12-29).
--
-- A Comunidade passa a ser o espaço da igreja: além da leitura em grupo, a
-- liderança (quem modera) sugere estudos, e cada pessoa escolhe se quer
-- fazer. Membro também pode sugerir: a sugestão espera a liderança aprovar.
--
--   1) group_studies: os estudos sugeridos em cada grupo. O conteúdo é uma
--      cópia só do roteiro (livro, capítulos, por que ler): nunca respostas,
--      rascunhos ou dias feitos de quem sugeriu — o banco remonta os dias
--      campo por campo. Uma sugestão pendente só é vista por quem a fez e
--      por quem modera. Somem com a conta de quem sugeriu.
--   2) group_study_members: quem começou cada estudo. Cada um vê só a
--      própria linha; o grupo (e a moderação) vê só quantas pessoas, sem
--      nomes.
--   3) Funções: ler, sugerir, aprovar, tirar e começar. Ninguém grava
--      direto nas tabelas.
--   4) Avisos: estudo publicado avisa o grupo (no máximo 3 por dia em cada
--      grupo); sugestão de membro avisa quem modera.
--   5) set_group_reading_goal (0125): desafio de leitura novo, ou rodada
--      nova (outro início), avisa o grupo pelo sino, no máximo uma vez por
--      dia em cada grupo. O resto da função é igual.
--
-- Para o app: sem a 0130 a parte Estudos do grupo não aparece; o resto
-- funciona igual. Os estudos do banco (public.studies) não mudam.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente. Precisa da 0072,
-- 0107, 0113, 0125 e 0128.

-- ── 1) Os estudos do grupo ──────────────────────────────────────────────
create table if not exists public.group_studies (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.reading_groups(id) on delete cascade,
  suggested_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  overview text check (char_length(overview) <= 1500),
  format text not null default 'thematic' check (format in ('thematic', 'book', 'crossref')),
  passages jsonb not null check (jsonb_typeof(passages) = 'array'),
  note text check (char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'published')),
  created_at timestamptz not null default now(),
  published_at timestamptz
);

create index if not exists group_studies_group_idx on public.group_studies (group_id, status, published_at desc);
create index if not exists group_studies_suggested_by_idx on public.group_studies (suggested_by);

alter table public.group_studies enable row level security;

drop policy if exists "membro ve os estudos do grupo" on public.group_studies;
create policy "membro ve os estudos do grupo" on public.group_studies
  for select to authenticated
  using (
    public.is_group_member(group_id)
    and (status = 'published' or suggested_by = (select auth.uid()) or public.is_group_moderator(group_id))
  );

revoke all on public.group_studies from anon, authenticated;
grant select on public.group_studies to authenticated;

-- ── 2) Quem começou ─────────────────────────────────────────────────────
create table if not exists public.group_study_members (
  group_study_id uuid not null references public.group_studies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  primary key (group_study_id, user_id)
);

create index if not exists group_study_members_user_idx on public.group_study_members (user_id);

alter table public.group_study_members enable row level security;

drop policy if exists "cada um ve so a propria participacao no estudo" on public.group_study_members;
create policy "cada um ve so a propria participacao no estudo" on public.group_study_members
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.group_study_members from anon, authenticated;
grant select on public.group_study_members to authenticated;

-- ── 3) Funções ──────────────────────────────────────────────────────────
-- Só o roteiro de cada dia, campo por campo: o que a pessoa escreveu no
-- estudo dela nunca vai junto, mesmo que o app mande.
create or replace function private.clean_study_days(p_days jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'book', left(d ->> 'book', 60),
    'chStart', (d ->> 'chStart')::int,
    'chEnd', (d ->> 'chEnd')::int,
    'reason', left(coalesce(d ->> 'reason', ''), 600)
  ) order by pos), '[]'::jsonb)
  from jsonb_array_elements(p_days) with ordinality as x(d, pos)
  where coalesce(d ->> 'book', '') <> ''
    and (d ->> 'chStart') ~ '^\d{1,3}$'
    and (d ->> 'chEnd') ~ '^\d{1,3}$'
$$;
revoke all on function private.clean_study_days(jsonb) from public, anon, authenticated;

-- O aviso de estudo publicado, para o grupo inteiro menos quem publicou.
create or replace function private.notify_group_study(p_study_id uuid, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select s.group_id, s.title, g.name into v
  from public.group_studies s join public.reading_groups g on g.id = s.group_id
  where s.id = p_study_id;
  if not found then return; end if;
  -- No máximo 3 avisos por dia em cada grupo (este já está publicado).
  if (select count(*) from public.group_studies
      where group_id = v.group_id and status = 'published' and published_at > now() - interval '1 day') > 3 then
    return;
  end if;
  insert into public.notifications (user_id, type, title, body, group_id)
  select m.user_id, 'group_study',
         case when public.user_lang(m.user_id) = 'en' then 'New study in ' || v.name else 'Novo estudo em ' || v.name end,
         v.title, v.group_id
  from public.reading_group_members m
  where m.group_id = v.group_id and m.status = 'joined' and m.user_id <> p_actor
    and not public.is_blocked_between(p_actor, m.user_id);
end;
$$;
revoke all on function private.notify_group_study(uuid, uuid) from public, anon, authenticated;

-- Os estudos do grupo para quem abre a tela. Quantas pessoas começaram vai
-- em número, sem nomes.
create or replace function public.get_group_studies(target_group_id uuid)
returns table (
  id uuid, title text, overview text, format text, passages jsonb, note text, status text,
  author_name text, is_mine boolean, people bigint, started_by_me boolean, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.title, s.overview, s.format, s.passages, s.note, s.status,
         case when public.is_blocked_between(auth.uid(), s.suggested_by) then null else p.name end,
         s.suggested_by = auth.uid(),
         (select count(*) from public.group_study_members gm where gm.group_study_id = s.id),
         exists (select 1 from public.group_study_members gm where gm.group_study_id = s.id and gm.user_id = auth.uid()),
         coalesce(s.published_at, s.created_at)
  from public.group_studies s
  left join public.profiles p on p.user_id = s.suggested_by
  where s.group_id = target_group_id
    and public.is_group_member(target_group_id)
    and (s.status = 'published' or s.suggested_by = auth.uid() or public.is_group_moderator(target_group_id))
  order by coalesce(s.published_at, s.created_at) desc
  limit 60;
$$;
revoke all on function public.get_group_studies(uuid) from public, anon;
grant execute on function public.get_group_studies(uuid) to authenticated;

-- Quem modera publica na hora; membro deixa a sugestão esperando.
create or replace function public.suggest_group_study(
  target_group_id uuid, p_title text, p_overview text, p_format text, p_passages jsonb, p_note text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_mod boolean;
  v_days jsonb;
  v_id uuid;
  v_group text;
begin
  if v_me is null or not public.is_group_member(target_group_id) then
    raise exception 'Só quem é do grupo pode sugerir um estudo.';
  end if;
  if public.is_group_silenced(target_group_id) then
    raise exception 'Você não pode publicar neste grupo agora.';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'O estudo precisa de um título.';
  end if;
  if p_passages is null or jsonb_typeof(p_passages) <> 'array' or jsonb_array_length(p_passages) > 366 then
    raise exception 'Estudo inválido.';
  end if;
  v_days := private.clean_study_days(p_passages);
  if jsonb_array_length(v_days) = 0 then
    raise exception 'O estudo precisa de pelo menos um dia de leitura.';
  end if;

  v_mod := public.is_group_moderator(target_group_id);
  if (select count(*) from public.group_studies where group_id = target_group_id) >= 60 then
    raise exception 'group_studies_full';
  end if;
  if not v_mod and (select count(*) from public.group_studies
      where group_id = target_group_id and suggested_by = v_me and status = 'pending') >= 3 then
    raise exception 'too_many_pending';
  end if;

  insert into public.group_studies (group_id, suggested_by, title, overview, format, passages, note, status, published_at)
  values (
    target_group_id, v_me, left(trim(p_title), 120), nullif(left(trim(coalesce(p_overview, '')), 1500), ''),
    case when p_format in ('thematic', 'book', 'crossref') then p_format else 'thematic' end,
    v_days, nullif(left(trim(coalesce(p_note, '')), 300), ''),
    case when v_mod then 'published' else 'pending' end,
    case when v_mod then now() end
  )
  returning group_studies.id into v_id;

  if v_mod then
    perform private.notify_group_study(v_id, v_me);
    return 'published';
  end if;

  select g.name into v_group from public.reading_groups g where g.id = target_group_id;
  insert into public.notifications (user_id, type, title, body, group_id)
  select m.user_id, 'group_study',
         case when public.user_lang(m.user_id) = 'en' then 'Study suggested in ' || v_group else 'Sugestão de estudo em ' || v_group end,
         left(trim(p_title), 120), target_group_id
  from public.reading_group_members m
  where m.group_id = target_group_id and m.status = 'joined' and m.role = 'moderator'
    and not public.is_blocked_between(v_me, m.user_id);
  return 'pending';
end;
$$;
revoke all on function public.suggest_group_study(uuid, text, text, text, jsonb, text) from public, anon;
grant execute on function public.suggest_group_study(uuid, text, text, text, jsonb, text) to authenticated;

-- Aprovar a sugestão de um membro: só quem modera o grupo dela.
create or replace function public.publish_group_study(p_study_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group uuid;
begin
  select group_id into v_group from public.group_studies where id = p_study_id;
  if v_group is null or not public.is_group_moderator(v_group) then
    raise exception 'Só um moderador pode publicar um estudo no grupo.';
  end if;
  update public.group_studies set status = 'published', published_at = now()
  where id = p_study_id and status = 'pending';
  if found then perform private.notify_group_study(p_study_id, auth.uid()); end if;
end;
$$;
revoke all on function public.publish_group_study(uuid) from public, anon;
grant execute on function public.publish_group_study(uuid) to authenticated;

-- Tirar do grupo: quem modera, ou quem sugeriu enquanto ainda espera. A
-- cópia de quem já começou é da pessoa e continua com ela.
create or replace function public.remove_group_study(p_study_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.group_studies;
begin
  select * into v from public.group_studies where id = p_study_id;
  if v.id is null then return; end if;
  if not (public.is_group_moderator(v.group_id)
      or (v.suggested_by = auth.uid() and v.status = 'pending' and public.is_group_member(v.group_id))) then
    raise exception 'Você não pode tirar este estudo do grupo.';
  end if;
  delete from public.group_studies where id = p_study_id;
end;
$$;
revoke all on function public.remove_group_study(uuid) from public, anon;
grant execute on function public.remove_group_study(uuid) to authenticated;

-- "Fazer este estudo": conta a pessoa uma vez só.
create or replace function public.start_group_study(p_study_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.group_study_members (group_study_id, user_id)
  select s.id, auth.uid() from public.group_studies s
  where s.id = p_study_id and s.status = 'published' and public.is_group_member(s.group_id)
  on conflict do nothing;
end;
$$;
revoke all on function public.start_group_study(uuid) from public, anon;
grant execute on function public.start_group_study(uuid) to authenticated;

-- ── 5) O aviso de desafio de leitura novo ───────────────────────────────
-- Para o grupo inteiro, menos quem definiu. Sem dizer o que se lê nem as
-- datas: a liderança pode corrigir logo depois, e o aviso não muda. Quem já
-- recebeu um do mesmo grupo no último dia não recebe outro.
create or replace function private.notify_group_challenge(p_group_id uuid, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  gname text;
begin
  select g.name into gname from public.reading_groups g where g.id = p_group_id;
  if not found then return; end if;
  insert into public.notifications (user_id, type, title, body, group_id)
  select m.user_id, 'group_challenge',
         case when public.user_lang(m.user_id) = 'en' then 'New reading challenge in ' || gname else 'Novo desafio de leitura em ' || gname end,
         case when public.user_lang(m.user_id) = 'en' then 'See what the group will read and join in.' else 'Veja o que o grupo vai ler e participe.' end,
         p_group_id
  from public.reading_group_members m
  where m.group_id = p_group_id and m.status = 'joined' and m.user_id <> p_actor
    and not public.is_blocked_between(p_actor, m.user_id)
    and not exists (
      select 1 from public.notifications n
      where n.user_id = m.user_id and n.type = 'group_challenge' and n.group_id = p_group_id
        and n.created_at > now() - interval '1 day'
    );
end;
$$;
revoke all on function private.notify_group_challenge(uuid, uuid) from public, anon, authenticated;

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

  -- Desafio novo ou rodada nova: o grupo fica sabendo (0130).
  if old_start is null or old_start <> p_starts_on then
    perform private.notify_group_challenge(p_group_id, auth.uid());
  end if;
end;
$$;
revoke all on function public.set_group_reading_goal(uuid, text, text[], date, date) from public, anon;
grant execute on function public.set_group_reading_goal(uuid, text, text[], date, date) to authenticated;
