-- Varredura final (2026-12): correções de permissão e consistência na
-- comunidade, todas sem mudar o que a interface já faz no caminho normal.
-- Cada bloco substitui a definição mais recente da função/política
-- (indicada no comentário), mudando só o que está descrito.


-- 1) leave_group_with_new_moderator (0063) — passar a moderação e sair.
-- Só conferia que quem chamava era MEMBRO: qualquer membro comum podia se
-- autopromover a "passar a moderação" pra um amigo do grupo e sair. Agora
-- exige ser moderador(a), como delete_group. O app só chama isso para a
-- moderadora única, então nada muda pra quem usa pela tela.
create or replace function public.leave_group_with_new_moderator(target_group_id uuid, new_moderator_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.reading_group_members
    where group_id = target_group_id and user_id = auth.uid()
      and status = 'joined' and role = 'moderator'
  ) then
    raise exception 'not_a_moderator';
  end if;

  if new_moderator_id = auth.uid() then
    raise exception 'new_moderator_must_be_someone_else';
  end if;

  if not exists (
    select 1 from public.reading_group_members
    where group_id = target_group_id and user_id = new_moderator_id and status = 'joined'
  ) then
    raise exception 'new_moderator_not_a_member';
  end if;

  update public.reading_group_members
    set role = 'moderator'
    where group_id = target_group_id and user_id = new_moderator_id and status = 'joined';

  update public.group_chapter_posts
    set anonymous = true
    where group_id = target_group_id and user_id = auth.uid();

  update public.group_comments
    set anonymous = true
    where group_id = target_group_id and user_id = auth.uid();

  update public.group_prayer_requests
    set anonymous = true
    where group_id = target_group_id and user_id = auth.uid() and scope = 'group';

  delete from public.reading_group_members
    where group_id = target_group_id and user_id = auth.uid();
end;
$$;
grant execute on function public.leave_group_with_new_moderator(uuid, uuid) to authenticated;


-- 2) get_supplication_requests (0074) — pedido anônimo devolvia o
-- author_id de verdade (só o nome era escondido). Mesmo mascaramento de
-- get_prayer_requests_feed: o próprio autor continua vendo o seu.
create or replace function public.get_supplication_requests(max_n int default 3)
returns table (
  id uuid, body text, anonymous boolean, author_id uuid, author_name text,
  scope text, group_id uuid, group_name text, created_at timestamptz,
  pray_count bigint, already_prayed boolean, already_prayed_ever boolean
)
language sql security definer stable set search_path = public
as $$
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
  order by cnt.n asc, r.created_at asc
  limit max_n;
$$;
grant execute on function public.get_supplication_requests(int) to authenticated;


-- 3) silence_group_member / remove_group_member (0066) — o registro na
-- moderação e o aviso "você foi silenciado/removido" saíam mesmo quando
-- nenhuma linha mudava (alvo moderador, já fora do grupo, convite
-- pendente). Agora só depois de mudar algo; senão, erro.
create or replace function public.silence_group_member(
  target_group_id uuid,
  target_user_id uuid,
  duration_days integer,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows integer;
begin
  if not public.is_group_moderator(target_group_id) then
    raise exception 'Só um moderador pode silenciar um membro.';
  end if;
  if target_user_id = auth.uid() then
    raise exception 'Não dá pra silenciar a si mesmo.';
  end if;
  if duration_days not in (1, 7, 30) then
    raise exception 'Duração inválida.';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Motivo é obrigatório pra silenciar.';
  end if;

  update public.reading_group_members
    set silenced_until = now() + (duration_days || ' days')::interval
    where group_id = target_group_id and user_id = target_user_id
      and role = 'member' and status = 'joined';
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Essa pessoa não é um membro comum deste grupo.';
  end if;

  insert into public.moderation_actions (scope, group_id, actor_id, target_user_id, action, reason, source)
  values ('group', target_group_id, auth.uid(), target_user_id, 'muted_user_' || duration_days || 'd', p_reason, 'manual');

  insert into public.notifications (user_id, type, title, body)
  values (
    target_user_id, 'moderation_decision',
    'Você foi silenciado no grupo por ' || duration_days || ' dias',
    'Motivo: ' || p_reason
  );
end;
$$;

create or replace function public.remove_group_member(
  target_group_id uuid,
  target_user_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows integer;
begin
  if not public.is_group_moderator(target_group_id) then
    raise exception 'Só um moderador pode remover um membro.';
  end if;
  if target_user_id = auth.uid() then
    raise exception 'Use "sair do grupo" pra remover a si mesmo.';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Motivo é obrigatório pra remover um membro.';
  end if;

  -- Sempre pelo botão "tornar admin" antes, nunca remover um moderador
  -- direto por aqui (mesma regra de 0047: a UI só mostra "remover" pra
  -- membros comuns).
  delete from public.reading_group_members
  where group_id = target_group_id and user_id = target_user_id and role = 'member';
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Essa pessoa não é um membro comum deste grupo.';
  end if;

  insert into public.moderation_actions (scope, group_id, actor_id, target_user_id, action, reason, source)
  values ('group', target_group_id, auth.uid(), target_user_id, 'removed_member', p_reason, 'manual');

  insert into public.notifications (user_id, type, title, body)
  values (target_user_id, 'moderation_decision', 'Você foi removido do grupo', 'Motivo: ' || p_reason);
end;
$$;


-- 4) Caixa de mensagens do grupo (get_group_messages de 0062 e
-- get_group_messages_summary de 0057):
-- - sem o corte de idade (meets_min_age, 0071) que as tabelas já têm: uma
--   conta abaixo de 18 lia as mensagens chamando a função direto;
-- - quem acabou de entrar via TODO o histórico do grupo como "não lido"
--   (sem marcação de leitura, o corte era 1970) — agora parte da entrada;
-- - pedidos de oração já encerrados seguiam contando e aparecendo.
create or replace function public.get_group_messages_summary()
returns table (group_id uuid, group_name text, unread_count integer, total_count integer)
language sql
security definer
stable
set search_path = public
as $$
  with my_groups as (
    select m.group_id, coalesce(mr.last_read_at, m.joined_at, m.created_at, '1970-01-01'::timestamptz) as since
    from public.reading_group_members m
    left join public.message_reads mr on mr.group_id = m.group_id and mr.user_id = auth.uid()
    where m.user_id = auth.uid() and m.status = 'joined' and not m.muted
      and public.meets_min_age()
  )
  select
    g.group_id,
    rg.name,
    (
      (select count(*)::int from public.group_chapter_posts p where p.group_id = g.group_id and p.user_id <> auth.uid() and p.created_at > g.since)
      + (select count(*)::int from public.group_prayer_requests r where r.group_id = g.group_id and r.scope = 'group' and r.status = 'open' and r.user_id <> auth.uid() and r.created_at > g.since)
      + (select count(*)::int from public.group_comments c where c.group_id = g.group_id and c.user_id <> auth.uid() and c.created_at > g.since)
    ) as unread_count,
    (
      (select count(*)::int from public.group_chapter_posts p where p.group_id = g.group_id and p.user_id <> auth.uid())
      + (select count(*)::int from public.group_prayer_requests r where r.group_id = g.group_id and r.scope = 'group' and r.status = 'open' and r.user_id <> auth.uid())
      + (select count(*)::int from public.group_comments c where c.group_id = g.group_id and c.user_id <> auth.uid())
    ) as total_count
  from my_groups g
  join public.reading_groups rg on rg.id = g.group_id;
$$;

create or replace function public.get_group_messages(max_n integer default 100)
returns table (
  id uuid, kind text, group_id uuid, group_name text,
  author_id uuid, author_name text, author_avatar_url text,
  body text, context_book text, context_chapter integer, created_at timestamptz,
  is_read boolean, locked boolean
)
language sql
security definer
stable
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
  order by (u.created_at <= g.since) asc, u.created_at desc
  limit max_n;
$$;


-- 5) Silêncio que sobrevive a sair e voltar (is_group_silenced, 0072).
-- silenced_until mora na linha de membro: sair do grupo e ser convidado de
-- novo por um amigo apagava o silêncio. Agora também vale o registro de
-- moderação ainda dentro do prazo. Parâmetros posicionais porque, dentro
-- de uma função SQL, a coluna a.target_user_id esconderia o parâmetro.
-- ('muted_user' sem sufixo é o silêncio de 7 dias da decisão de denúncia.)
create or replace function public.is_group_silenced(target_group_id uuid, target_user_id uuid default auth.uid())
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.reading_group_members m
    where m.group_id = $1 and m.user_id = $2
      and m.silenced_until is not null and m.silenced_until > now()
  ) or exists (
    select 1 from public.moderation_actions a
    where a.scope = 'group' and a.group_id = $1 and a.target_user_id = $2
      and a.action in ('muted_user', 'muted_user_1d', 'muted_user_7d', 'muted_user_30d')
      and a.created_at + case a.action
            when 'muted_user_1d' then interval '1 day'
            when 'muted_user_30d' then interval '30 days'
            else interval '7 days' end > now()
  );
$$;
grant execute on function public.is_group_silenced(uuid, uuid) to authenticated;

-- E quem está silenciado também não comenta em pedido de oração do grupo
-- (0070 deixou esse caminho pra depois; era o único aberto).
drop policy if exists "quem ve o pedido pode comentar" on public.group_prayer_comments;
create policy "quem ve o pedido pode comentar" on public.group_prayer_comments
  for insert
  with check (
    auth.uid() = user_id
    and public.can_see_prayer_request(prayer_request_id)
    and not exists (
      select 1 from public.group_prayer_requests r
      where r.id = group_prayer_comments.prayer_request_id
        and r.scope = 'group'
        and public.is_group_silenced(r.group_id)
    )
  );


-- 6) Quantas pessoas aceitaram cada plano de grupo — só o número. A
-- leitura direta de group_reading_plan_members só enxerga a própria linha
-- (RLS), então o "N aceitaram" mostrava sempre 1. Não expõe quem.
create or replace function public.get_group_plan_accepted_counts(p_plan_ids uuid[])
returns table (plan_id uuid, accepted_count integer)
language sql
security definer
stable
set search_path = public
as $$
  select pm.plan_id, count(*)::int
  from public.group_reading_plan_members pm
  join public.group_reading_plans p on p.id = pm.plan_id
  where pm.plan_id = any(p_plan_ids)
    and pm.status = 'accepted'
    and public.is_group_member(p.group_id)
  group by pm.plan_id;
$$;
revoke execute on function public.get_group_plan_accepted_counts(uuid[]) from public, anon;
grant execute on function public.get_group_plan_accepted_counts(uuid[]) to authenticated;
