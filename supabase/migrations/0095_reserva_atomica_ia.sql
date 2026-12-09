-- Limite de IA que não fura com pedidos em paralelo (S2 da varredura).
--
-- Antes, o gasto do mês só subia DEPOIS de a IA responder (add_ai_usage),
-- e o limite diário de 40 perguntas do chat era contado com um select e
-- só gravado no fim. Quem disparasse muitos pedidos ao mesmo tempo passava
-- por todas as conferências antes de qualquer contador subir.
--
-- Agora:
--   * reserve_ai_usage soma uma estimativa ao gasto do mês ANTES de gerar,
--     num único UPDATE condicional (a linha fica travada; pedidos
--     simultâneos esperam um pelo outro e reavaliam a condição). Se o mês
--     já bateu o teto, não reserva e devolve false.
--   * settle_ai_usage acerta no fim: troca a estimativa pelo custo real
--     (soma custo - reserva) e conta a chamada e os tokens.
--   * claim_chat_question conta as perguntas do dia e grava a pergunta na
--     mesma transação, sob uma trava por pessoa — duas perguntas
--     simultâneas não enxergam o mesmo total.
--
-- As três são só do servidor (service_role), como add_ai_usage.

create or replace function public.reserve_ai_usage(
  p_user_id uuid, p_month text, p_est_micros bigint, p_limit_micros bigint
) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into public.ai_usage_monthly (user_id, month)
  values (p_user_id, p_month)
  on conflict (user_id, month) do nothing;

  update public.ai_usage_monthly
     set cost_micros = cost_micros + greatest(p_est_micros, 0),
         updated_at = now()
   where user_id = p_user_id and month = p_month
     and cost_micros < p_limit_micros;
  return found;
end;
$$;

create or replace function public.settle_ai_usage(
  p_user_id uuid, p_month text, p_reserved_micros bigint, p_cost_micros bigint,
  p_input_tokens bigint, p_output_tokens bigint
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_used boolean := greatest(p_cost_micros, 0) > 0 or greatest(p_input_tokens, 0) > 0 or greatest(p_output_tokens, 0) > 0;
  v_total bigint;
begin
  insert into public.ai_usage_monthly (user_id, month, cost_micros, calls, input_tokens, output_tokens, updated_at)
  values (p_user_id, p_month, greatest(p_cost_micros, 0), case when v_used then 1 else 0 end,
          greatest(p_input_tokens, 0), greatest(p_output_tokens, 0), now())
  on conflict (user_id, month) do update set
    cost_micros = greatest(public.ai_usage_monthly.cost_micros + greatest(p_cost_micros, 0) - greatest(p_reserved_micros, 0), 0),
    calls = public.ai_usage_monthly.calls + case when v_used then 1 else 0 end,
    input_tokens = public.ai_usage_monthly.input_tokens + greatest(p_input_tokens, 0),
    output_tokens = public.ai_usage_monthly.output_tokens + greatest(p_output_tokens, 0),
    updated_at = now()
  returning cost_micros into v_total;
  return v_total;
end;
$$;

-- Devolve a pergunta gravada (id, created_at) e quantas a pessoa fez desde
-- p_since contando esta. Passou do limite: id e created_at nulos, used =
-- o total que já havia, e nada é gravado.
create or replace function public.claim_chat_question(
  p_user_id uuid, p_passage_key text, p_content text, p_since timestamptz, p_max int
) returns table (id uuid, created_at timestamptz, used int)
language plpgsql security definer set search_path = public as $$
declare
  v_used int;
  v_id uuid;
  v_at timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('claim_chat_question:' || p_user_id::text, 0));

  select count(*) into v_used
    from public.text_ai_chats c
   where c.user_id = p_user_id and c.role = 'user' and c.created_at >= p_since;

  if v_used >= p_max then
    return query select null::uuid, null::timestamptz, v_used;
    return;
  end if;

  insert into public.text_ai_chats (user_id, passage_key, role, content)
  values (p_user_id, p_passage_key, 'user', p_content)
  returning text_ai_chats.id, text_ai_chats.created_at into v_id, v_at;

  return query select v_id, v_at, v_used + 1;
end;
$$;

revoke all on function public.reserve_ai_usage(uuid, text, bigint, bigint) from public, anon, authenticated;
revoke all on function public.settle_ai_usage(uuid, text, bigint, bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.claim_chat_question(uuid, text, text, timestamptz, int) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, text, bigint, bigint) to service_role;
grant execute on function public.settle_ai_usage(uuid, text, bigint, bigint, bigint, bigint) to service_role;
grant execute on function public.claim_chat_question(uuid, text, text, timestamptz, int) to service_role;
