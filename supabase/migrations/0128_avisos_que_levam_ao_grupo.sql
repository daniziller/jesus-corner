-- 0128 — Avisos que levam ao grupo (varredura de 2026-12-29).
--
-- 1) notifications.group_id: de qual grupo o aviso fala. A linha do sino
--    passa a abrir esse grupo; antes tinha uma seta que não levava a lugar
--    nenhum. Avisos antigos ficam sem grupo (e sem seta).
-- 2) send_group_encouragement (a mensagem do moderador, 0117): igual, agora
--    guardando o grupo.
-- 3) respond_to_group_join_request (0101): ao aceitar, quem pediu para
--    entrar recebe o aviso "Você entrou em …" — antes não ficava sabendo.
--    Recusar continua sem aviso, como hoje.
--
-- Para o app: sem a 0128 o sino funciona como antes (a busca é refeita sem
-- a coluna). A coluna vai na exportação dos dados da pessoa, que já leva
-- todas as colunas de notifications.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente. Precisa da 0113
-- (user_lang) e da 0117.

-- ── 1) O grupo do aviso ─────────────────────────────────────────────────
alter table public.notifications
  add column if not exists group_id uuid references public.reading_groups(id) on delete set null;

-- Para o "on delete set null" não varrer a tabela ao apagar um grupo.
create index if not exists notifications_group_id_idx on public.notifications (group_id) where group_id is not null;

-- ── 2) Mensagem do moderador ────────────────────────────────────────────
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

  insert into public.notifications (user_id, type, title, body, group_id)
  select uid, 'group_encouragement',
         case when public.user_lang(uid) = 'en'
           then 'Message from ' || coalesce(gname, 'your group')
           else 'Mensagem de ' || coalesce(gname, 'seu grupo')
         end,
         p_message,
         target_group_id
  from (select distinct unnest(coalesce(target_user_ids, '{}')) as uid) alvo
  where public.is_group_member(target_group_id, uid)
    and not public.is_blocked_between(auth.uid(), uid);
end;
$function$;

revoke all on function public.send_group_encouragement(uuid, uuid[], text) from public, anon;
grant execute on function public.send_group_encouragement(uuid, uuid[], text) to authenticated;

-- ── 3) Pedido de entrada aceito: avisa quem pediu ───────────────────────
create or replace function public.respond_to_group_join_request(target_group_id uuid, target_user_id uuid, accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_en boolean;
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

      select g.name into v_name from public.reading_groups g where g.id = target_group_id;
      v_en := public.user_lang(target_user_id) = 'en';
      insert into public.notifications (user_id, type, title, body, group_id)
      values (
        target_user_id, 'group_joined',
        case when v_en then 'You joined ' || coalesce(v_name, 'the group') else 'Você entrou em ' || coalesce(v_name, 'um grupo') end,
        case when v_en then 'Your request was accepted. Open the group to take part.' else 'Seu pedido foi aceito. Abra o grupo para participar.' end,
        target_group_id
      );
    end if;
  else
    delete from public.reading_group_members
    where group_id = target_group_id and user_id = target_user_id and status = 'requested';
  end if;
end;
$$;

revoke all on function public.respond_to_group_join_request(uuid, uuid, boolean) from public, anon;
grant execute on function public.respond_to_group_join_request(uuid, uuid, boolean) to authenticated;
