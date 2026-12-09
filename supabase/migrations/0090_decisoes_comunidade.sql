-- Duas decisões de produto da comunidade (pedido dela, 2026-12-09).
--
-- 1) Pedido de amizade por e-mail sem revelar quem tem conta (C4).
-- A 0086 já respondia "pedido enviado" nos dois casos (tem conta / não
-- tem), mas o pedido pendente aparecia na lista de enviados de quem pediu,
-- com o nome da pessoa — dava pra descobrir se um e-mail tem conta no app
-- (num app bíblico, isso revela convicção religiosa). Agora o pedido feito
-- por e-mail fica escondido de quem pediu (hidden_from_requester) até ser
-- aceito: quem pediu não vê, não conta e não cancela. Quem recebeu vê e
-- responde como sempre. Aceito, a amizade aparece normal para os dois.
--
-- Conferido o que mais lê friendships: is_friend_with, can_view_profile,
-- get_friend_friends_list, get_friend_progress_summary,
-- invite_friend_to_group e as políticas de profiles e friend_activity só
-- olham amizade 'accepted'; a de profiles que olha 'pending' só abre o
-- perfil de quem PEDIU para quem RECEBEU. Faltavam a política de leitura e
-- a de apagar (sem ela, um "apagar tudo o que eu pedi" contaria a linha
-- escondida). A exportação de dados (api/export-my-data.js) lê com o
-- service role e tira essas linhas no código.
--
-- 2) Quem foi removido de um grupo não volta por convite de amigo (C12).
-- Só um moderador do grupo pode trazê-lo de volta: convidando ele mesmo,
-- ou aprovando o pedido feito pelo código de convite (redeem_group_invite_
-- code já cria só um pedido 'requested', que depende de
-- respond_to_group_join_request, só de moderador). invite_friend_to_group
-- (definição mais recente: 0002) passa a recusar com 'removed_from_group'
-- quando há em moderation_actions uma remoção ('removed_member') daquela
-- pessoa naquele grupo e quem convida não é moderador. Convites pendentes
-- feitos antes desta migração por quem não é moderador são apagados.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase e rode.
-- Idempotente.


-- ── 1) Amizade por e-mail ──────────────────────────────────────────────

alter table public.friendships add column if not exists hidden_from_requester boolean not null default false;

drop policy if exists "friendships visiveis pros dois lados" on public.friendships;
create policy "friendships visiveis pros dois lados" on public.friendships
  for select
  using (
    auth.uid() = addressee_id
    or (auth.uid() = requester_id and (status = 'accepted' or not hidden_from_requester))
  );

-- Mesma regra para apagar: quem recebeu recusa ou desfaz; quem pediu só
-- cancela o que consegue ver (antes era "qualquer lado", 0002).
drop policy if exists "qualquer lado desfaz" on public.friendships;
create policy "qualquer lado desfaz" on public.friendships
  for delete
  using (
    auth.uid() = addressee_id
    or (auth.uid() = requester_id and (status = 'accepted' or not hidden_from_requester))
  );

-- Cópia de 0086, mudando só o insert (o pedido nasce escondido de quem
-- pediu).
create or replace function public.request_friend_by_email(p_caller uuid, p_email text, p_max integer default 20)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target uuid;
begin
  if p_caller is null or coalesce(trim(p_email), '') = '' then
    return 'invalid';
  end if;
  if (select count(*) from public.friend_email_requests
        where user_id = p_caller and created_at > now() - interval '1 day') >= p_max then
    return 'rate_limited';
  end if;
  insert into public.friend_email_requests (user_id) values (p_caller);

  select u.id into v_target
    from auth.users u
    join public.profiles p on p.user_id = u.id
    where lower(u.email) = lower(trim(p_email)) and p.deleted_at is null
    limit 1;

  if v_target is null then
    return 'not_found';
  end if;
  if v_target = p_caller then
    return 'self';
  end if;
  -- Já são amigos, ou já há pedido em qualquer direção: nada a fazer.
  if exists (select 1 from public.friendships
               where (requester_id = p_caller and addressee_id = v_target)
                  or (requester_id = v_target and addressee_id = p_caller)) then
    return 'exists';
  end if;
  insert into public.friendships (requester_id, addressee_id, hidden_from_requester) values (p_caller, v_target, true);
  return 'sent';
end;
$$;

revoke all on function public.request_friend_by_email(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.request_friend_by_email(uuid, text, integer) to service_role;


-- ── 2) Removido não volta por convite de amigo ─────────────────────────

-- Cópia de 0002 com a trava nova antes do insert.
create or replace function public.invite_friend_to_group(target_group_id uuid, friend_user_id uuid)
returns public.reading_group_members
language plpgsql
security definer
set search_path = public
as $$
declare
  new_member public.reading_group_members;
begin
  if not exists (
    select 1 from public.reading_group_members
    where group_id = target_group_id and user_id = auth.uid() and status = 'joined'
  ) then
    raise exception 'Você não é membro desse grupo.';
  end if;

  if not exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = auth.uid() and addressee_id = friend_user_id)
        or (addressee_id = auth.uid() and requester_id = friend_user_id))
  ) then
    raise exception 'Só dá pra convidar quem já é seu amigo.';
  end if;

  -- Removido deste grupo por um moderador: só um moderador traz de volta.
  -- O app reconhece a mensagem 'removed_from_group' (GrupoPessoas.jsx).
  if exists (
    select 1 from public.moderation_actions a
    where a.group_id = target_group_id and a.target_user_id = friend_user_id
      and a.action = 'removed_member'
  ) and not public.is_group_moderator(target_group_id) then
    raise exception 'removed_from_group';
  end if;

  insert into public.reading_group_members (group_id, user_id, status, invited_by)
  values (target_group_id, friend_user_id, 'invited', auth.uid())
  on conflict (group_id, user_id) do nothing
  returning * into new_member;

  return new_member;
end;
$$;

-- Convites ainda pendentes que um membro comum mandou a quem tinha sido
-- removido (antes desta migração): sem isso, a pessoa ainda podia aceitar
-- e voltar sem moderador nenhum.
delete from public.reading_group_members m
where m.status = 'invited'
  and exists (
    select 1 from public.moderation_actions a
    where a.group_id = m.group_id and a.target_user_id = m.user_id
      and a.action = 'removed_member'
  )
  and (m.invited_by is null or not public.is_group_moderator(m.group_id, m.invited_by));
