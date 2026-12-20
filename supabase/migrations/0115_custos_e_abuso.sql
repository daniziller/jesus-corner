-- Revisão de segurança (2026-12-20): fecha três caminhos de gasto e abuso
-- achados na revisão do servidor. Nenhum vazava dado de outra pessoa; todos
-- deixavam alguém gastar dinheiro do app ou usar o nosso remetente de e-mail.
--
-- 1. Chat sobre o texto (text_ai_chats): o app podia gravar mensagens
--    direto na tabela, de qualquer tamanho, inclusive com role 'assistant'.
--    As últimas 10 entram no prompt da pergunta seguinte, então "respostas"
--    forjadas de 100 mil caracteres encareciam cada chamada e furavam o
--    limite de 500 caracteres por pergunta. Agora só o servidor grava: a
--    pergunta já entrava por claim_chat_question (0095) e a resposta passa a
--    ser gravada com o service role (api/chat-about-text.js). A leitura da
--    própria conversa pelo app continua igual.
--
-- 2. Convidar amigo por e-mail (request_friend_by_email, 0090): o teto de 20
--    por dia contava e depois gravava, sem trava — pedidos simultâneos
--    passavam todos. Agora conta e grava sob uma trava por pessoa (como
--    claim_chat_question). E cada endereço recebe no máximo um convite a
--    cada 2 dias, venha de quem vier: a tentativa guarda o md5 do e-mail
--    (target_hash, apagado com a linha em 2 dias por api/retention.js) e,
--    se o endereço já foi pedido nesse intervalo e não tem conta, a função
--    devolve 'already_invited' e o endpoint não manda outro e-mail. Para
--    quem pediu, a resposta continua a mesma — não revela quem tem conta.
--
-- 3. Voz natural (claim_tts_generation, 0081): ganha um teto por mês além
--    do teto do dia (o endpoint passa 60 por dia e 600 por mês — ver
--    api/_lib/ttsLimit.js), conferidos sob uma trava por pessoa. O
--    parâmetro novo tem default null: o código que ainda chama com três
--    argumentos continua funcionando, só sem o teto do mês.
--
-- O que fica igual para o app: ler a conversa do chat, o pedido de amizade
-- por e-mail e a voz natural funcionam como antes.
--
-- Precisa estar aplicada ANTES do deploy do código desta revisão: sem ela,
-- a resposta do chat é gravada normalmente (o service role ignora RLS), mas
-- os tetos novos da voz e do convite não valem.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

-- ── 1. Chat: só o servidor grava ────────────────────────────────────────
drop policy if exists "usuario insere as proprias mensagens" on public.text_ai_chats;

-- ── 2. Convite por e-mail ───────────────────────────────────────────────
alter table public.friend_email_requests add column if not exists target_hash text;
create index if not exists friend_email_requests_target_created_idx
  on public.friend_email_requests (target_hash, created_at)
  where target_hash is not null;

create or replace function public.request_friend_by_email(p_caller uuid, p_email text, p_max integer default 20)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target uuid;
  v_hash text;
  v_recent boolean;
begin
  if p_caller is null or coalesce(trim(p_email), '') = '' then
    return 'invalid';
  end if;
  -- Uma tentativa por vez por pessoa: o total do dia não é lido por dois
  -- pedidos ao mesmo tempo.
  perform pg_advisory_xact_lock(hashtextextended('request_friend_by_email:' || p_caller::text, 0));
  if (select count(*) from public.friend_email_requests
        where user_id = p_caller and created_at > now() - interval '1 day') >= p_max then
    return 'rate_limited';
  end if;

  v_hash := md5(lower(trim(p_email)));
  -- Uma vez por vez por endereço também: duas pessoas convidando o mesmo
  -- e-mail ao mesmo tempo não mandam dois.
  perform pg_advisory_xact_lock(hashtextextended('friend_invite_target:' || v_hash, 0));
  v_recent := exists (select 1 from public.friend_email_requests
                       where target_hash = v_hash and created_at > now() - interval '2 days');
  insert into public.friend_email_requests (user_id, target_hash) values (p_caller, v_hash);

  select u.id into v_target
    from auth.users u
    join public.profiles p on p.user_id = u.id
    where lower(u.email) = lower(trim(p_email)) and p.deleted_at is null
    limit 1;

  if v_target is null then
    return case when v_recent then 'already_invited' else 'not_found' end;
  end if;
  if v_target = p_caller then
    return 'self';
  end if;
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

-- ── 3. Voz natural: teto do mês ─────────────────────────────────────────
-- A assinatura muda (um parâmetro a mais): a versão de três argumentos sai,
-- senão as duas conviveriam e a chamada com três ficaria ambígua.
drop function if exists public.claim_tts_generation(uuid, text, integer);

create or replace function public.claim_tts_generation(
  p_user_id uuid, p_day text, p_max integer, p_month_max integer default null
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
begin
  -- Dia e mês conferidos sob uma trava por pessoa: pedidos simultâneos não
  -- leem o mesmo total do mês.
  perform pg_advisory_xact_lock(hashtextextended('claim_tts_generation:' || p_user_id::text, 0));
  if p_month_max is not null and (
       select coalesce(sum(generated), 0) from public.tts_daily_usage
        where user_id = p_user_id and day like left(p_day, 7) || '-%'
     ) >= p_month_max then
    return null;
  end if;

  insert into public.tts_daily_usage (user_id, day, generated, updated_at)
  values (p_user_id, p_day, 1, now())
  on conflict (user_id, day) do update
    set generated = public.tts_daily_usage.generated + 1, updated_at = now()
    where public.tts_daily_usage.generated < p_max
  returning generated into v_total;
  -- Primeira do dia com teto zero, ou já no teto: nada foi somado.
  if v_total is null or v_total > p_max then
    if v_total is not null then
      update public.tts_daily_usage set generated = generated - 1 where user_id = p_user_id and day = p_day;
    end if;
    return null;
  end if;
  return v_total;
end;
$$;

revoke all on function public.claim_tts_generation(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_tts_generation(uuid, text, integer, integer) to service_role;
