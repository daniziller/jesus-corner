-- Avisos gerados pelo banco no idioma de quem recebe.
--
-- Os avisos de moderação do grupo (mensagem removida, silenciado, removido),
-- o recado do moderador e o comentário "Novo desafio" saíam sempre em
-- português, mesmo pra quem usa o app em inglês. O idioma da conta fica em
-- auth.users.raw_user_meta_data->>'language' (mesmo critério do servidor,
-- ver api/_lib/userLang.js).

create or replace function public.user_lang(target_user_id uuid)
returns text
language sql
stable
security definer
set search_path to 'public'
as $$
  select case when (select u.raw_user_meta_data->>'language' from auth.users u where u.id = target_user_id) = 'en'
              then 'en' else 'pt' end;
$$;

-- Só as funções do próprio banco chamam (elas rodam como dono).
revoke all on function public.user_lang(uuid) from public, anon, authenticated;

create or replace function public.decide_group_message_report(target_report_id uuid, p_decision text, p_decision_reason text default null::text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  r record;
  notif_title text;
  en boolean;
begin
  select * into r from public.group_message_reports where id = target_report_id;
  if r is null then
    raise exception 'Denúncia não encontrada.';
  end if;
  if r.status = 'resolved' then
    raise exception 'Esta denúncia já foi decidida.';
  end if;
  if not public.is_group_moderator(r.group_id) then
    raise exception 'Só um moderador do grupo pode decidir sobre esta denúncia.';
  end if;
  if p_decision not in ('deleted_message', 'muted_user', 'removed_member', 'kept_message') then
    raise exception 'Decisão inválida.';
  end if;
  if p_decision <> 'kept_message' and coalesce(trim(p_decision_reason), '') = '' then
    raise exception 'Motivo é obrigatório pra esta decisão.';
  end if;

  if p_decision = 'deleted_message' then
    if r.message_kind = 'comment' then
      delete from public.group_comments where id = r.message_id and group_id = r.group_id;
    else
      delete from public.group_chapter_posts where id = r.message_id and group_id = r.group_id;
    end if;
  elsif p_decision = 'muted_user' then
    update public.reading_group_members
      set silenced_until = now() + interval '7 days'
      where group_id = r.group_id and user_id = r.reported_user_id;
  elsif p_decision = 'removed_member' then
    perform public.remove_group_member(r.group_id, r.reported_user_id, p_decision_reason);
  end if;

  update public.group_message_reports
    set status = 'resolved',
        decision = p_decision,
        decision_reason = nullif(trim(coalesce(p_decision_reason, '')), ''),
        decided_by = auth.uid(),
        decided_at = now()
    where id = target_report_id;

  -- 'removed_member' não grava nem avisa aqui: remove_group_member já faz
  -- as duas coisas (desde 0066).
  if p_decision <> 'removed_member' then
    insert into public.moderation_actions (scope, group_id, actor_id, target_user_id, action, reason, source, source_id)
    values ('group', r.group_id, auth.uid(), r.reported_user_id, p_decision, p_decision_reason, 'message_report', target_report_id);
    if p_decision <> 'kept_message' then
      en := public.user_lang(r.reported_user_id) = 'en';
      notif_title := case p_decision
        when 'deleted_message' then case when en then 'One of your messages was removed' else 'Uma mensagem sua foi removida' end
        when 'muted_user' then case when en then 'You were muted in the group for 7 days' else 'Você foi silenciado no grupo por 7 dias' end
      end;
      insert into public.notifications (user_id, type, title, body)
      values (r.reported_user_id, 'moderation_decision', notif_title,
              case when en then 'Reason: ' else 'Motivo: ' end || p_decision_reason);
    end if;
  end if;
end;
$function$;

create or replace function public.remove_group_member(target_group_id uuid, target_user_id uuid, p_reason text default null::text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_rows integer;
  en boolean;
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

  en := public.user_lang(target_user_id) = 'en';
  insert into public.notifications (user_id, type, title, body)
  values (target_user_id, 'moderation_decision',
          case when en then 'You were removed from the group' else 'Você foi removido do grupo' end,
          case when en then 'Reason: ' else 'Motivo: ' end || p_reason);
end;
$function$;

create or replace function public.silence_group_member(target_group_id uuid, target_user_id uuid, duration_days integer, p_reason text default null::text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_rows integer;
  en boolean;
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

  en := public.user_lang(target_user_id) = 'en';
  insert into public.notifications (user_id, type, title, body)
  values (
    target_user_id, 'moderation_decision',
    case when en
      then 'You were muted in the group for ' || duration_days || case when duration_days = 1 then ' day' else ' days' end
      else 'Você foi silenciado no grupo por ' || duration_days || case when duration_days = 1 then ' dia' else ' dias' end
    end,
    case when en then 'Reason: ' else 'Motivo: ' end || p_reason
  );
end;
$function$;

create or replace function public.send_group_encouragement(target_group_id uuid, target_user_ids uuid[], p_message text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  gname text;
  uid uuid;
begin
  if not public.is_group_moderator(target_group_id) then
    raise exception 'Só um moderador pode escrever pros membros do grupo.';
  end if;
  if coalesce(trim(p_message), '') = '' then
    raise exception 'Escreva uma mensagem.';
  end if;

  select name into gname from public.reading_groups where id = target_group_id;

  foreach uid in array target_user_ids loop
    if public.is_group_member(target_group_id, uid) and not public.is_blocked_between(auth.uid(), uid) then
      insert into public.notifications (user_id, type, title, body)
      values (uid, 'group_encouragement',
              case when public.user_lang(uid) = 'en'
                then 'Message from ' || coalesce(gname, 'your group')
                else 'Mensagem de ' || coalesce(gname, 'seu grupo')
              end,
              p_message);
    end if;
  end loop;
end;
$function$;

-- O comentário "Novo desafio" fica no mural do grupo, pra todos: sai no
-- idioma em que o desafio foi criado (p_lang).
create or replace function public.publish_group_challenge(target_group_id uuid, p_title text, p_explanation text, p_leader_text text, p_lang text, p_days jsonb, p_starts_at date, p_pause_group_plan boolean)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare new_id uuid; day_count integer; latest_plan_id uuid;
begin
  if not public.is_group_moderator(target_group_id) then raise exception 'Só um moderador pode publicar um desafio pro grupo.'; end if;
  insert into public.group_challenges (group_id, created_by, title, explanation, leader_text, lang, days, starts_at, pause_group_plan)
  values (target_group_id, auth.uid(), p_title, p_explanation, p_leader_text, coalesce(p_lang, 'pt'), p_days, coalesce(p_starts_at, current_date), coalesce(p_pause_group_plan, false))
  returning id into new_id;
  if p_pause_group_plan then
    day_count := jsonb_array_length(p_days);
    select id into latest_plan_id from public.group_reading_plans where group_id = target_group_id order by created_at desc limit 1;
    if latest_plan_id is not null then
      update public.group_reading_plans set starts_at = greatest(starts_at, coalesce(p_starts_at, current_date) + day_count) where id = latest_plan_id;
    end if;
  end if;
  insert into public.group_comments (group_id, user_id, body)
  values (target_group_id, auth.uid(), case when p_lang = 'en' then '📖 New challenge: ' else '📖 Novo desafio: ' end || p_title);
  return new_id;
end; $function$;
