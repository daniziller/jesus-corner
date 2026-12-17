-- Jesus' Corner — funções de apoio do RLS só respondem sobre quem pergunta.
--
-- Auditoria do Supabase de 2026-12-16. As funções de apoio abaixo são
-- SECURITY DEFINER, ficam no schema public (exposto pela API) e recebem o id
-- da pessoa como parâmetro. Qualquer conta logada conseguia chamá-las direto
-- (/rest/v1/rpc/...) com o id de OUTRA pessoa e saber:
--   * meets_min_age(pessoa) — se ela é menor de 18 (lê a data de nascimento
--     em auth.users). O mais sensível: LGPD e menores;
--   * is_friend_with(a, b) — se duas pessoas quaisquer são amigas;
--   * is_group_member / is_group_member_or_invited / is_group_moderator /
--     is_group_silenced(grupo, pessoa) — se alguém está, foi convidado, modera
--     ou está silenciado num grupo;
--   * is_study_invitee / can_see_prayer_request(x, pessoa) — convites de
--     estudo e pedidos de oração visíveis a outra pessoa.
-- O id de alguém se descobre pelo nome de usuário (resolve_username).
--
-- Por que não só tirar o EXECUTE nem mudar o schema: as policies de RLS chamam
-- essas funções no papel de quem lê (authenticated), então precisam do
-- EXECUTE; e 14 outras funções as chamam pelo nome public.x(...).
--
-- O que muda:
--   * a lógica de cada uma vai, igual, para private.x — SECURITY DEFINER, num
--     schema que a API não expõe;
--   * public.x continua com o mesmo nome, parâmetros e padrões (as policies
--     apontam para ela pelo OID, que o CREATE OR REPLACE mantém), mas vira
--     SECURITY INVOKER: quando quem roda é anon ou authenticated — uma
--     policy ou uma chamada direta pela API — e o id pedido não é o da
--     própria pessoa, responde false sem consultar nada. Dentro das funções
--     SECURITY DEFINER (que rodam como o dono, ex. send_group_encouragement
--     conferindo cada destinatário) e na service role, nada muda.
-- Todas as policies e funções de hoje chamam com o id padrão (auth.uid()) ou
-- de dentro de uma função SECURITY DEFINER, então o app continua igual.
--
-- De carona, da mesma auditoria:
--   * funções de trigger SECURITY DEFINER perdem o EXECUTE de anon e
--     authenticated (o trigger dispara sem precisar dele; só a API deixava
--     de listá-las como RPC);
--   * consents tinha dois índices idênticos: fica um.
--
-- Teste: scripts/test-funcoes-de-apoio.mjs (texto) e, num Postgres local,
-- o roteiro descrito nele.
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ── A lógica, igual à de antes, em private ──────────────────────────────

create or replace function private.meets_min_age(target_user_id uuid)
returns boolean
language plpgsql stable security definer
set search_path = public
as $$
declare
  raw_birthdate text;
  parsed_birthdate date;
begin
  select au.raw_user_meta_data->>'birthdate' into raw_birthdate
  from auth.users au
  where au.id = target_user_id;

  if raw_birthdate is null then
    return true; -- sem data informada (conta legada) = não restringe
  end if;

  begin
    parsed_birthdate := raw_birthdate::date;
  exception when others then
    return true; -- data malformada = não trava (mesma tolerância do cliente)
  end;

  return parsed_birthdate <= (current_date - interval '18 years');
end;
$$;

create or replace function private.is_friend_with(target_user_id uuid, viewer_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and (
        (requester_id = viewer_id and addressee_id = target_user_id)
        or (requester_id = target_user_id and addressee_id = viewer_id)
      )
  );
$$;

create or replace function private.is_group_member(target_group_id uuid, target_user_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.reading_group_members
    where group_id = target_group_id and user_id = target_user_id and status = 'joined'
  ) and private.meets_min_age(target_user_id);
$$;

create or replace function private.is_group_member_or_invited(target_group_id uuid, target_user_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.reading_group_members
    where group_id = target_group_id and user_id = target_user_id
  );
$$;

create or replace function private.is_group_moderator(target_group_id uuid, target_user_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.reading_group_members
    where group_id = target_group_id and user_id = target_user_id and status = 'joined' and role = 'moderator'
  ) and private.meets_min_age(target_user_id);
$$;

create or replace function private.is_group_silenced(target_group_id uuid, target_user_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.reading_group_members m
    where m.group_id = $1 and m.user_id = $2
      and m.silenced_until is not null and m.silenced_until > now()
  ) or exists (
    -- $1/$2, como no original: moderation_actions tem uma coluna
    -- target_user_id, e o nome do parâmetro seria lido como a coluna.
    select 1 from public.moderation_actions a
    where a.scope = 'group' and a.group_id = $1 and a.target_user_id = $2
      and a.action in ('muted_user', 'muted_user_1d', 'muted_user_7d', 'muted_user_30d')
      and a.created_at + case a.action
            when 'muted_user_1d' then interval '1 day'
            when 'muted_user_30d' then interval '30 days'
            else interval '7 days' end > now()
  );
$$;

create or replace function private.is_study_invitee(target_study_id uuid, viewer_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.study_invitees
    where study_id = target_study_id and invitee_id = viewer_id
  );
$$;

create or replace function private.can_see_prayer_request(target_request_id uuid, viewer_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_prayer_requests r
    where r.id = target_request_id
      and (
        r.user_id = viewer_id
        or (r.scope = 'group' and private.is_group_member(r.group_id, viewer_id))
        or (r.scope = 'friends' and private.is_friend_with(r.user_id, viewer_id))
      )
  );
$$;

-- Função nova nasce com EXECUTE para PUBLIC: só quem chama as de public
-- (as policies, como authenticated) e a service role.
revoke all on function
  private.meets_min_age(uuid),
  private.is_friend_with(uuid, uuid),
  private.is_group_member(uuid, uuid),
  private.is_group_member_or_invited(uuid, uuid),
  private.is_group_moderator(uuid, uuid),
  private.is_group_silenced(uuid, uuid),
  private.is_study_invitee(uuid, uuid),
  private.can_see_prayer_request(uuid, uuid)
from public, anon;
grant execute on function
  private.meets_min_age(uuid),
  private.is_friend_with(uuid, uuid),
  private.is_group_member(uuid, uuid),
  private.is_group_member_or_invited(uuid, uuid),
  private.is_group_moderator(uuid, uuid),
  private.is_group_silenced(uuid, uuid),
  private.is_study_invitee(uuid, uuid),
  private.can_see_prayer_request(uuid, uuid)
to authenticated, service_role;

-- ── public.x: mesmo nome, parâmetros e padrões; só sobre si ─────────────
-- `current_user in ('anon', 'authenticated')`: quem roda é a própria pessoa
-- (policy ou chamada direta). Dentro de uma função SECURITY DEFINER o
-- current_user é o dono, e na service role é service_role: ali vale qualquer id.

create or replace function public.meets_min_age(target_user_id uuid default auth.uid())
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select case
    when current_user in ('anon', 'authenticated') and target_user_id is distinct from auth.uid() then false
    else private.meets_min_age(target_user_id)
  end;
$$;

create or replace function public.is_friend_with(target_user_id uuid, viewer_id uuid default auth.uid())
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select case
    when current_user in ('anon', 'authenticated') and viewer_id is distinct from auth.uid() then false
    else private.is_friend_with(target_user_id, viewer_id)
  end;
$$;

create or replace function public.is_group_member(target_group_id uuid, target_user_id uuid default auth.uid())
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select case
    when current_user in ('anon', 'authenticated') and target_user_id is distinct from auth.uid() then false
    else private.is_group_member(target_group_id, target_user_id)
  end;
$$;

create or replace function public.is_group_member_or_invited(target_group_id uuid, target_user_id uuid default auth.uid())
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select case
    when current_user in ('anon', 'authenticated') and target_user_id is distinct from auth.uid() then false
    else private.is_group_member_or_invited(target_group_id, target_user_id)
  end;
$$;

create or replace function public.is_group_moderator(target_group_id uuid, target_user_id uuid default auth.uid())
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select case
    when current_user in ('anon', 'authenticated') and target_user_id is distinct from auth.uid() then false
    else private.is_group_moderator(target_group_id, target_user_id)
  end;
$$;

create or replace function public.is_group_silenced(target_group_id uuid, target_user_id uuid default auth.uid())
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select case
    when current_user in ('anon', 'authenticated') and target_user_id is distinct from auth.uid() then false
    else private.is_group_silenced(target_group_id, target_user_id)
  end;
$$;

create or replace function public.is_study_invitee(target_study_id uuid, viewer_id uuid default auth.uid())
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select case
    when current_user in ('anon', 'authenticated') and viewer_id is distinct from auth.uid() then false
    else private.is_study_invitee(target_study_id, viewer_id)
  end;
$$;

create or replace function public.can_see_prayer_request(target_request_id uuid, viewer_id uuid default auth.uid())
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select case
    when current_user in ('anon', 'authenticated') and viewer_id is distinct from auth.uid() then false
    else private.can_see_prayer_request(target_request_id, viewer_id)
  end;
$$;

-- ── Funções de trigger: ninguém chama pela API ──────────────────────────
-- O EXECUTE só é conferido ao criar o trigger, não quando ele dispara.
revoke execute on function
  public.handle_new_user(),
  public.handle_group_member_joined(),
  public.handle_group_member_left(),
  public.handle_new_challenge(),
  public.sync_profile_name(),
  public.bump_study_uses_count(),
  public.bump_study_report_count(),
  public.notify_contact_message()
from public, anon, authenticated;

-- ── consents: dois índices idênticos (user_id, purpose, created_at desc) ─
drop index if exists public.consents_user_purpose_created_idx;
