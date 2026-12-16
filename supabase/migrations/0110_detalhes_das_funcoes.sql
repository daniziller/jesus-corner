-- Jesus' Corner — revisão das funções de 2026-12-16: os detalhes pequenos.
-- Nenhum abria dado de ninguém; são validações que faltavam.
--
-- 1) mark_group_challenge_day_done aceitava qualquer número de dia
--    (negativo, além do fim do desafio, de um dia que ainda não chegou) e
--    gravava em completed_days. O app conta os dias a partir de 0 (dia 0 =
--    starts_at, HomeScreen.jsx). Agora o dia tem de existir no desafio e já
--    ter chegado. "Já ter chegado" usa a data UTC do servidor com um dia de
--    folga, porque o app usa a data local de quem marca: no Brasil a data
--    local nunca passa da UTC, mas quem está à frente de UTC pode estar um
--    dia adiante.
--
-- 2) report_group_message deixava a mesma pessoa denunciar a mesma
--    mensagem várias vezes — cada vez uma linha nova na fila do moderador.
--    Agora é uma denúncia por pessoa e mensagem: repetir devolve a
--    denúncia que já existe, sem erro (para o app, deu certo do mesmo
--    jeito). Um índice único garante isso mesmo em duas chamadas ao mesmo
--    tempo (em 2026-12-16 não havia nenhuma repetida).
--
-- 3) create_admin_report gravava qualquer pessoa e quaisquer mensagens
--    como anexo, mesmo de fora do grupo. Agora a pessoa anexada tem de ter
--    ligação com o grupo (está nele, foi convidada, pediu para entrar ou
--    foi removida dele) e só ficam as mensagens que são do grupo (recados
--    ou posts da sala do capítulo). Uma mensagem apagada entre escolher e
--    enviar sai da lista em vez de travar o relatório.
--
-- 4) get_group_messages não tinha teto para max_n. O app pede 20 ou 100;
--    agora fica entre 1 e 200.
--
-- create or replace mantém as permissões de execução de cada função.
-- Seguro rodar mais de uma vez (idempotente). Pressupõe 0109 já rodada.

-- 1) Dia do desafio ---------------------------------------------------

create or replace function public.mark_group_challenge_day_done(target_challenge_id uuid, day_index integer)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  ch record;
begin
  select c.group_id, c.starts_at, jsonb_array_length(coalesce(c.days, '[]'::jsonb)) as total
  into ch
  from public.group_challenges c
  where c.id = target_challenge_id;

  if ch.group_id is null or not public.is_group_member(ch.group_id) then
    raise exception 'Só quem é do grupo marca um dia do desafio.';
  end if;
  if day_index is null or day_index < 0 or day_index >= ch.total then
    raise exception 'invalid_day';
  end if;
  if day_index > (current_date - ch.starts_at) + 1 then
    raise exception 'day_not_reached';
  end if;

  insert into public.group_challenge_members (challenge_id, user_id, completed_days)
  values (target_challenge_id, auth.uid(), array[day_index])
  on conflict (challenge_id, user_id) do update
  set completed_days = (select array_agg(distinct d) from unnest(public.group_challenge_members.completed_days || day_index) d);
end;
$function$;

-- 2) Uma denúncia por pessoa e mensagem -------------------------------

create unique index if not exists group_message_reports_reporter_message_unique
  on public.group_message_reports (reporter_id, message_id);

create or replace function public.report_group_message(target_group_id uuid, p_message_kind text, p_message_id uuid, p_reported_user_id uuid, p_message_snapshot text, p_reason text, p_reason_detail text default null::text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  new_id uuid;
  real_author uuid;
  real_body text;
begin
  if not public.is_group_member(target_group_id) then
    raise exception 'Você precisa ser do grupo pra denunciar uma mensagem dele.';
  end if;
  if p_message_kind not in ('comment', 'chapter_post') then
    raise exception 'Tipo de mensagem inválido.';
  end if;
  if p_reason not in ('propaganda', 'cobranca', 'linguagem_agressiva', 'conteudo_improprio', 'outro') then
    raise exception 'Motivo inválido.';
  end if;

  if p_message_kind = 'comment' then
    select c.user_id, c.body into real_author, real_body
    from public.group_comments c
    where c.id = p_message_id and c.group_id = target_group_id;
  else
    select cp.user_id, cp.body into real_author, real_body
    from public.group_chapter_posts cp
    where cp.id = p_message_id and cp.group_id = target_group_id;
  end if;

  if real_author is null or (p_reported_user_id is not null and real_author <> p_reported_user_id) then
    raise exception 'Mensagem não encontrada neste grupo.';
  end if;
  if real_author = auth.uid() then
    raise exception 'Não dá pra denunciar a própria mensagem.';
  end if;

  -- Já denunciou esta mensagem: devolve a denúncia que existe.
  select r.id into new_id
  from public.group_message_reports r
  where r.reporter_id = auth.uid() and r.message_id = p_message_id;
  if new_id is not null then
    return new_id;
  end if;

  insert into public.group_message_reports (
    group_id, message_kind, message_id, message_snapshot,
    reported_user_id, reporter_id, reason, reason_detail
  ) values (
    target_group_id, p_message_kind, p_message_id, real_body,
    real_author, auth.uid(), p_reason, nullif(trim(coalesce(p_reason_detail, '')), '')
  )
  on conflict (reporter_id, message_id) do nothing
  returning id into new_id;

  -- Duas chamadas ao mesmo tempo: a outra gravou primeiro.
  if new_id is null then
    select r.id into new_id
    from public.group_message_reports r
    where r.reporter_id = auth.uid() and r.message_id = p_message_id;
  end if;
  return new_id;
end;
$function$;

-- 3) Anexos do relatório ao Master ------------------------------------

create or replace function public.create_admin_report(target_group_id uuid, p_category text, p_body text, p_attached_user_id uuid default null::uuid, p_attached_message_ids uuid[] default '{}'::uuid[])
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  new_id uuid;
  valid_message_ids uuid[];
begin
  if not public.is_group_moderator(target_group_id) then raise exception 'Só um moderador pode reportar em nome do grupo.'; end if;
  if p_category not in ('member', 'app_error', 'ai_response', 'billing', 'other') then raise exception 'Categoria inválida.'; end if;
  if coalesce(trim(p_body), '') = '' then raise exception 'Descreva o que está acontecendo.'; end if;

  if p_attached_user_id is not null
     and not exists (select 1 from public.reading_group_members m where m.group_id = target_group_id and m.user_id = p_attached_user_id)
     and not exists (select 1 from public.group_bans b where b.group_id = target_group_id and b.user_id = p_attached_user_id) then
    raise exception 'attached_user_not_in_group';
  end if;

  select coalesce(array_agg(distinct x.id), '{}')
  into valid_message_ids
  from unnest(coalesce(p_attached_message_ids, '{}')) as x(id)
  where exists (select 1 from public.group_comments c where c.id = x.id and c.group_id = target_group_id)
     or exists (select 1 from public.group_chapter_posts cp where cp.id = x.id and cp.group_id = target_group_id);

  insert into public.admin_reports (group_id, created_by, category, body, attached_user_id, attached_message_ids)
  values (target_group_id, auth.uid(), p_category, p_body, p_attached_user_id, valid_message_ids)
  returning id into new_id;
  return new_id;
end;
$function$;

-- 4) Teto em get_group_messages ---------------------------------------

create or replace function public.get_group_messages(max_n integer default 100)
returns table(id uuid, kind text, group_id uuid, group_name text, author_id uuid, author_name text, author_avatar_url text, body text, context_book text, context_chapter integer, created_at timestamp with time zone, is_read boolean, locked boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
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
      case when public.has_completed_chapter(p.book, p.chapter) then p.body else null end as body,
      p.book as context_book, p.chapter as context_chapter,
      p.created_at,
      not public.has_completed_chapter(p.book, p.chapter) as locked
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
$function$;
