-- Jesus' Corner — varredura de 2026-12-19: o que só o banco resolve.
--
-- 1) A migração 0061 (hub de Estudos) nunca tinha sido rodada em produção:
--    faltavam studies.minutes_per_day, reviewed e group_id. O app pede essas
--    colunas em toda leitura de public.studies, então o banco público de
--    estudos, "Dos seus grupos", "publicados por mim" e publicar um estudo
--    davam erro (e o app mostrava lista vazia). Repetida aqui, idempotente.
-- 2) Quem publica um estudo podia mandar junto uses_count, report_count,
--    hidden e system_author_name (a policy de INSERT só confere o autor).
--    Um gatilho zera esses campos em toda inserção vinda do app.
-- 3) Pedido de entrada no grupo por código chegava ao moderador sem nome:
--    o perfil só é visível entre membros já 'joined'. Uma função devolve os
--    pedidos com nome, só para moderador do grupo.
-- 4) Quem entrava no grupo depois do envio do plano nunca recebia o convite
--    do plano. O gatilho de entrada passa a convidar para o plano mais
--    recente do grupo.
-- 5) O selo de mensagens novas só zerava em "Marcar lidas". Nova função
--    marca UM grupo como lido — o app chama ao abrir o grupo.
--
-- Seguro rodar mais de uma vez.

-- ── 1. Colunas e regras da 0061 ───────────────────────────────────────────
alter table public.studies add column if not exists minutes_per_day integer not null default 15;
alter table public.studies add column if not exists reviewed boolean not null default true;
alter table public.studies add column if not exists group_id uuid references public.reading_groups(id) on delete cascade;

alter table public.studies drop constraint if exists studies_visibility_check;
alter table public.studies add constraint studies_visibility_check check (visibility in ('invited', 'public', 'group'));

alter table public.studies drop constraint if exists studies_group_visibility_check;
alter table public.studies add constraint studies_group_visibility_check check (
  (visibility = 'group' and group_id is not null) or (visibility <> 'group' and group_id is null)
);

create index if not exists studies_group_idx on public.studies (group_id) where group_id is not null;

drop policy if exists "estudos visiveis pelo escopo" on public.studies;
create policy "estudos visiveis pelo escopo" on public.studies
  for select
  to authenticated
  using (
    (select auth.uid()) = author_id
    or (visibility = 'public' and not hidden)
    or (visibility = 'invited' and public.is_study_invitee(id))
    or (visibility = 'group' and not hidden and public.is_group_member(group_id))
  );

drop policy if exists "autor publica estudo" on public.studies;
create policy "autor publica estudo" on public.studies
  for insert
  with check (
    (select auth.uid()) = author_id
    and (visibility <> 'group' or public.is_group_moderator(group_id))
  );

drop policy if exists "marcar uso e so meu" on public.study_uses;
create policy "marcar uso e so meu" on public.study_uses
  for insert
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.studies s
      where s.id = study_uses.study_id
        and (
          (s.visibility = 'public' and not s.hidden)
          or (s.visibility = 'invited' and public.is_study_invitee(s.id))
          or (s.visibility = 'group' and not s.hidden and public.is_group_member(s.group_id))
          or s.author_id = (select auth.uid())
        )
    )
  );

-- ── 2. Publicar não escolhe contadores nem "autor do sistema" ─────────────
-- Sem security definer de propósito: current_user é o papel de quem chama
-- (o app entra como 'authenticated'; o servidor e o painel, não).
create or replace function public.studies_sanitize_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.uses_count := 0;
    new.report_count := 0;
    new.hidden := false;
    new.reviewed := true;
    new.system_author_name := null;
  end if;
  return new;
end;
$$;

drop trigger if exists studies_sanitize_insert on public.studies;
create trigger studies_sanitize_insert
  before insert on public.studies
  for each row execute function public.studies_sanitize_insert();

-- ── 3. Pedidos de entrada com o nome de quem pediu ────────────────────────
create or replace function public.get_group_join_requests(target_group_id uuid)
returns table (user_id uuid, name text, created_at timestamptz)
language sql
stable security definer
set search_path = public
as $$
  select m.user_id, p.name, m.created_at
  from public.reading_group_members m
  left join public.profiles p on p.user_id = m.user_id
  where m.group_id = target_group_id
    and m.status = 'requested'
    and public.is_group_moderator(target_group_id)
  order by m.created_at asc;
$$;

revoke all on function public.get_group_join_requests(uuid) from public, anon;
grant execute on function public.get_group_join_requests(uuid) to authenticated;

-- ── 4. Quem entra depois recebe o convite do plano do grupo ───────────────
create or replace function public.handle_group_member_joined()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'joined' and (old.status is distinct from 'joined') then
    insert into public.reading_challenge_progress (challenge_id, user_id)
    select c.id, new.user_id
    from public.reading_challenges c
    where c.group_id = new.group_id and c.ends_at > now()
    on conflict (challenge_id, user_id) do nothing;

    -- O plano mais recente é "o" plano do grupo (não existe encerrar).
    -- Entra como convite: ninguém tem a leitura trocada sem aceitar.
    insert into public.group_reading_plan_members (plan_id, user_id, status)
    select p.id, new.user_id, 'invited'
    from public.group_reading_plans p
    where p.group_id = new.group_id
    order by p.created_at desc
    limit 1
    on conflict (plan_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

-- Quem já está no grupo e ficou sem convite do plano atual.
insert into public.group_reading_plan_members (plan_id, user_id, status)
select latest.id, m.user_id, 'invited'
from (
  select distinct on (group_id) id, group_id
  from public.group_reading_plans
  order by group_id, created_at desc
) latest
join public.reading_group_members m on m.group_id = latest.group_id and m.status = 'joined'
on conflict (plan_id, user_id) do nothing;

-- ── 5. Abrir o grupo marca as mensagens dele como lidas ───────────────────
create or replace function public.mark_group_read(target_group_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.message_reads (user_id, group_id, last_read_at)
  select auth.uid(), m.group_id, now()
  from public.reading_group_members m
  where m.user_id = auth.uid() and m.group_id = target_group_id and m.status = 'joined'
  on conflict (user_id, group_id) do update set last_read_at = excluded.last_read_at;
end;
$$;

revoke all on function public.mark_group_read(uuid) from public, anon;
grant execute on function public.mark_group_read(uuid) to authenticated;
