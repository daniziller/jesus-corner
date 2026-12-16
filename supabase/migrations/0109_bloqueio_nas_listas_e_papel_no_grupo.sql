-- Jesus' Corner — revisão das funções de 2026-12-16: bloqueio em todas as
-- listas e quem pode tirar a moderação de alguém.
--
-- 1) Bloqueio que não escondia a pessoa. Bloquear promete "você não vê
--    mais essa pessoa", e o feed de pedidos, os recados e as mensagens já
--    filtram com is_blocked_between. Três funções não filtravam, e o
--    bloqueio desfaz a amizade mas não tira ninguém dos grupos em comum:
--    - get_supplication_requests (a lista "interceder") mostrava o pedido
--      de oração do grupo de quem foi bloqueado, com o nome;
--    - get_my_prayer_requests mostrava os pedidos abertos do grupo dela;
--    - group_chapter_marks contava os destaques dela no capítulo e mostrava
--      o nome e a nota.
--    As três ganham o mesmo filtro, nos dois sentidos (is_blocked_between
--    vale para quem bloqueou e para quem foi bloqueado). O resto de cada
--    função fica igual ao que estava em produção.
--
-- 2) Qualquer moderador rebaixava qualquer outro, inclusive quem criou o
--    grupo — que depois podia ser silenciado ou removido —, dava para
--    deixar o grupo sem moderador, e a troca não ficava registrada.
--    Agora, em set_group_member_role:
--    - quem criou o grupo não perde a moderação por aqui (para deixar o
--      grupo, leave_group_with_new_moderator passa a moderação adiante);
--    - tirar a moderação de OUTRA pessoa é só de quem criou o grupo. Se
--      quem criou já não modera o grupo (saiu), qualquer moderador pode,
--      senão ninguém mais conseguiria;
--    - cada moderador pode deixar de moderar por conta própria;
--    - o grupo nunca fica sem moderador;
--    - tornar alguém moderador continua aberto a qualquer moderador;
--    - toda troca vai para moderation_actions (promoted_moderator /
--      demoted_moderator).
--    Os erros novos têm códigos fixos que o app traduz: cannot_demote_creator,
--    only_creator_demotes, last_moderator, not_a_member.
--
-- create or replace mantém as permissões de execução de cada função.
-- Seguro rodar mais de uma vez (idempotente). Pressupõe 0108 já rodada.

-- 1) Bloqueio ---------------------------------------------------------

create or replace function public.get_supplication_requests(max_n integer default 3)
returns table(id uuid, body text, anonymous boolean, author_id uuid, author_name text, scope text, group_id uuid, group_name text, created_at timestamp with time zone, pray_count bigint, already_prayed boolean, already_prayed_ever boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    r.id, r.body, r.anonymous,
    case when r.anonymous and r.user_id <> auth.uid() then null else r.user_id end,
    case when r.anonymous and r.user_id <> auth.uid() then null else p.name end,
    r.scope, r.group_id, g.name, r.created_at,
    coalesce(cnt.n, 0),
    exists (
      select 1 from public.group_prayer_intentions gi
      where gi.prayer_request_id = r.id and gi.user_id = auth.uid() and gi.prayed_date = current_date
    ),
    exists (
      select 1 from public.group_prayer_intentions gi
      where gi.prayer_request_id = r.id and gi.user_id = auth.uid()
    )
  from public.group_prayer_requests r
  join public.profiles p on p.user_id = r.user_id
  left join public.reading_groups g on g.id = r.group_id
  left join lateral (
    select count(distinct gi2.user_id) as n from public.group_prayer_intentions gi2
    where gi2.prayer_request_id = r.id
  ) cnt on true
  where r.status = 'open'
    and (
      (r.scope = 'only_me' and r.user_id = auth.uid())
      or (r.scope = 'group' and r.user_id <> auth.uid() and public.is_group_member(r.group_id))
      or (r.scope = 'friends' and r.user_id <> auth.uid() and public.is_friend_with(r.user_id))
    )
    and not public.is_blocked_between(auth.uid(), r.user_id)
  order by cnt.n asc, r.created_at asc
  limit max_n;
$function$;

create or replace function public.get_my_prayer_requests(max_n integer default 100)
returns table(id uuid, body text, scope text, group_id uuid, group_name text, is_mine boolean, status text, resposta text, nota_resposta text, created_at timestamp with time zone, respondido_em timestamp with time zone, pray_count bigint, days_prayed bigint, already_prayed_today boolean, comment_count bigint)
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    r.id, r.body, r.scope, r.group_id, g.name,
    r.user_id = auth.uid(),
    r.status, r.resposta, r.nota_resposta,
    r.created_at, r.respondido_em,
    coalesce(cnt.people, 0),
    coalesce(cnt.mine_days, 0),
    coalesce(cnt.prayed_today, false),
    coalesce(cc.n, 0)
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
    or (
      r.status = 'open' and r.scope = 'group' and public.is_group_member(r.group_id)
      and not public.is_blocked_between(auth.uid(), r.user_id)
    )
  order by (r.status = 'open') desc, r.created_at desc
  limit max_n;
$function$;

create or replace function public.group_chapter_marks(target_group_id uuid, target_book text, target_chapter integer)
returns table(verse integer, marks integer, sharers jsonb)
language sql
stable security definer
set search_path to 'public'
as $function$
  with hl as (
    select m.user_id, pr.name, pr.is_public, h.value as h
    from public.reading_group_members m
    join public.user_data d on d.user_id = m.user_id
    join public.profiles pr on pr.user_id = m.user_id
    cross join lateral jsonb_array_elements(coalesce(d.highlights, '[]'::jsonb)) as h(value)
    where m.group_id = target_group_id
      and m.status = 'joined'
      and m.user_id <> auth.uid()
      and public.is_group_member(target_group_id)
      and not public.is_blocked_between(auth.uid(), m.user_id)
      and (h.value->>'book') = target_book
      and (h.value->>'chapter')::int = target_chapter
      and coalesce((h.value->>'hidden')::boolean, false) = false
  ),
  per_verse as (
    select (v.value)::int as verse, hl.user_id, hl.name, hl.is_public,
           case when coalesce(hl.h->'sharedGroupIds', '[]'::jsonb) ? target_group_id::text
                then hl.h->>'text' end as note
    from hl
    cross join lateral jsonb_array_elements_text(coalesce(hl.h->'verses', '[]'::jsonb)) as v(value)
  )
  select verse,
         count(distinct user_id)::int as marks,
         coalesce(jsonb_agg(distinct jsonb_build_object('name', name, 'note', nullif(note, ''))) filter (where is_public), '[]'::jsonb) as sharers
  from per_verse
  group by verse
  order by verse;
$function$;

-- 2) Papel no grupo ---------------------------------------------------

create or replace function public.set_group_member_role(target_group_id uuid, target_user_id uuid, new_role text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  me uuid := auth.uid();
  creator uuid;
  current_role_of_target text;
begin
  if new_role not in ('member', 'moderator') then
    raise exception 'role inválida: %', new_role;
  end if;

  if me is null or not exists (
    select 1 from public.reading_group_members
    where group_id = target_group_id and user_id = me
      and role = 'moderator' and status = 'joined'
  ) then
    raise exception 'Só um moderador pode mudar o papel de outro membro.';
  end if;

  select role into current_role_of_target
  from public.reading_group_members
  where group_id = target_group_id and user_id = target_user_id and status = 'joined';
  if current_role_of_target is null then
    raise exception 'not_a_member';
  end if;
  if current_role_of_target = new_role then
    return;
  end if;

  if new_role = 'member' then
    select created_by into creator from public.reading_groups where id = target_group_id;

    if target_user_id = creator then
      raise exception 'cannot_demote_creator';
    end if;

    -- Tirar a moderação de outra pessoa é de quem criou o grupo, enquanto
    -- quem criou ainda modera o grupo.
    if target_user_id <> me
       and me is distinct from creator
       and exists (
         select 1 from public.reading_group_members
         where group_id = target_group_id and user_id = creator
           and role = 'moderator' and status = 'joined'
       ) then
      raise exception 'only_creator_demotes';
    end if;

    if not exists (
      select 1 from public.reading_group_members
      where group_id = target_group_id and status = 'joined'
        and role = 'moderator' and user_id <> target_user_id
    ) then
      raise exception 'last_moderator';
    end if;
  end if;

  update public.reading_group_members
  set role = new_role
  where group_id = target_group_id and user_id = target_user_id and status = 'joined';

  insert into public.moderation_actions (scope, group_id, actor_id, target_user_id, action, source)
  values ('group', target_group_id, me, target_user_id,
          case when new_role = 'moderator' then 'promoted_moderator' else 'demoted_moderator' end,
          'manual');
end;
$function$;
