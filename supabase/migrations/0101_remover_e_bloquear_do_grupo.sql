-- 0101_remover_e_bloquear_do_grupo.sql
--
-- O moderador remove alguém do grupo e essa pessoa fica bloqueada DAQUELE
-- grupo: não volta pelo código de convite, nem por convite de um membro
-- comum. Só um moderador pode trazê-la de volta (convidando, ou aceitando
-- um pedido de entrada antigo) — e isso desfaz o bloqueio.
--
-- Antes: remove_group_member tirava a pessoa, mas o código de convite
-- continuava gerando um pedido de entrada; e a trava contra o convite de
-- membro comum (0090) olhava para moderation_actions, que é histórico e
-- nunca "desfaz" — quem voltou pelas mãos do moderador e depois saiu
-- ficava travado para sempre. Agora o estado vive em group_bans e o
-- histórico continua em moderation_actions.
--
-- Não tem nada a ver com o bloqueio entre pessoas (user_blocks, 0099):
-- aquele é de uma pessoa para outra, em todo o app; este é do grupo.

create table if not exists public.group_bans (
  group_id uuid not null references public.reading_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  banned_by uuid references public.profiles(user_id) on delete set null,
  reason text,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_bans_user_idx on public.group_bans (user_id);

alter table public.group_bans enable row level security;
-- Só os moderadores do grupo leem; ninguém grava direto (só as funções abaixo).
drop policy if exists "moderador ve quem saiu bloqueado" on public.group_bans;
create policy "moderador ve quem saiu bloqueado" on public.group_bans
  for select using (public.is_group_moderator(group_id));

-- Quem já tinha sido removido e não voltou continua sem poder voltar.
insert into public.group_bans (group_id, user_id, banned_by, reason, created_at)
select distinct on (a.group_id, a.target_user_id) a.group_id, a.target_user_id, p_actor.user_id, a.reason, a.created_at
from public.moderation_actions a
join public.reading_groups g on g.id = a.group_id
join public.profiles p_target on p_target.user_id = a.target_user_id
left join public.profiles p_actor on p_actor.user_id = a.actor_id
where a.action = 'removed_member'
  and not exists (
    select 1 from public.reading_group_members m
    where m.group_id = a.group_id and m.user_id = a.target_user_id and m.status = 'joined'
  )
order by a.group_id, a.target_user_id, a.created_at desc
on conflict (group_id, user_id) do nothing;

create or replace function public.is_banned_from_group(target_group_id uuid, target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.group_bans b where b.group_id = target_group_id and b.user_id = target_user_id);
$$;
-- Só as funções acima usam (rodam como dono); ninguém consulta direto.
revoke all on function public.is_banned_from_group(uuid, uuid) from public, anon, authenticated;

-- ── remove_group_member: remove E bloqueia do grupo ───────────────────────
-- Mesma função de antes (versão mais recente no banco), com o bloqueio.
create or replace function public.remove_group_member(target_group_id uuid, target_user_id uuid, p_reason text default null)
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

  -- Nunca um moderador direto por aqui (tirar a moderação antes).
  delete from public.reading_group_members
  where group_id = target_group_id and user_id = target_user_id and role = 'member';
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Essa pessoa não é um membro comum deste grupo.';
  end if;

  insert into public.group_bans (group_id, user_id, banned_by, reason)
  values (target_group_id, target_user_id, auth.uid(), trim(p_reason))
  on conflict (group_id, user_id) do update
    set banned_by = excluded.banned_by, reason = excluded.reason, created_at = now();

  insert into public.moderation_actions (scope, group_id, actor_id, target_user_id, action, reason, source)
  values ('group', target_group_id, auth.uid(), target_user_id, 'removed_member', p_reason, 'manual');

  insert into public.notifications (user_id, type, title, body)
  values (target_user_id, 'moderation_decision', 'Você foi removido do grupo', 'Motivo: ' || p_reason);
end;
$$;

-- ── Código de convite: quem foi removido não pede para entrar de novo ─────
create or replace function public.redeem_group_invite_code(code text)
returns public.reading_groups
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.reading_groups;
begin
  select * into target from public.reading_groups where invite_code = upper(trim(code));
  if target.id is null then
    raise exception 'invalid_code';
  end if;

  if exists (
    select 1 from public.reading_group_members
    where group_id = target.id and user_id = auth.uid()
  ) then
    raise exception 'already_in_group';
  end if;

  -- O app reconhece a mensagem (ComunidadeRaiz.jsx).
  if public.is_banned_from_group(target.id, auth.uid()) then
    raise exception 'removed_from_group';
  end if;

  insert into public.reading_group_members (group_id, user_id, status)
  values (target.id, auth.uid(), 'requested');

  return target;
end;
$$;

-- ── Convite de amigo: membro comum não traz de volta; moderador traz ──────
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

  if public.is_banned_from_group(target_group_id, friend_user_id) then
    -- O app reconhece a mensagem 'removed_from_group' (GrupoPessoas.jsx).
    if not public.is_group_moderator(target_group_id) then
      raise exception 'removed_from_group';
    end if;
    -- O moderador decidiu trazer a pessoa de volta.
    delete from public.group_bans where group_id = target_group_id and user_id = friend_user_id;
  end if;

  insert into public.reading_group_members (group_id, user_id, status, invited_by)
  values (target_group_id, friend_user_id, 'invited', auth.uid())
  on conflict (group_id, user_id) do nothing
  returning * into new_member;

  return new_member;
end;
$$;

-- ── Pedido de entrada: aceitar é decisão do moderador e desfaz o bloqueio ─
create or replace function public.respond_to_group_join_request(target_group_id uuid, target_user_id uuid, accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_group_moderator(target_group_id) then
    raise exception 'Só um moderador pode responder pedidos de entrada.';
  end if;

  if accept then
    update public.reading_group_members
    set status = 'joined', joined_at = now()
    where group_id = target_group_id and user_id = target_user_id and status = 'requested';
    if found then
      delete from public.group_bans where group_id = target_group_id and user_id = target_user_id;
    end if;
  else
    delete from public.reading_group_members
    where group_id = target_group_id and user_id = target_user_id and status = 'requested';
  end if;
end;
$$;
