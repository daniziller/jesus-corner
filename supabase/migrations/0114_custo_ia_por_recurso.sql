-- Custo de IA por recurso (pedido dela, 2026-12-20).
--
-- ai_usage_monthly (0079) guarda o gasto de cada pessoa por mês, num
-- número só. O painel do admin ("Custo de IA") passou a mostrar esse
-- gasto, e faltava saber EM QUÊ ele foi: estudos, perguntas, resumos...
--
-- Esta tabela guarda o mesmo gasto aberto por recurso (o `feature` que
-- cada endpoint passa para meterAi, em api/_lib/aiBudget.js). Ela é só um
-- detalhamento: o limite mensal continua sendo conferido em
-- ai_usage_monthly, e nada aqui muda o que a pessoa pode usar. O que foi
-- gasto antes desta migração fica sem detalhe.
--
-- Só o servidor grava (service_role, pela função abaixo). Cada pessoa lê
-- as próprias linhas, como em ai_usage_monthly.

create table if not exists public.ai_usage_by_feature (
  user_id uuid not null references auth.users (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  feature text not null check (char_length(feature) between 1 and 60),
  cost_micros bigint not null default 0 check (cost_micros >= 0),
  calls integer not null default 0 check (calls >= 0),
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, month, feature)
);

create index if not exists ai_usage_by_feature_month_idx on public.ai_usage_by_feature (month);

alter table public.ai_usage_by_feature enable row level security;

drop policy if exists "cada um le o proprio uso de ia por recurso" on public.ai_usage_by_feature;
create policy "cada um le o proprio uso de ia por recurso" on public.ai_usage_by_feature
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.add_ai_feature_usage(
  p_user_id uuid,
  p_month text,
  p_feature text,
  p_cost_micros bigint,
  p_input_tokens bigint,
  p_output_tokens bigint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.ai_usage_by_feature (user_id, month, feature, cost_micros, calls, input_tokens, output_tokens, updated_at)
  values (p_user_id, p_month, p_feature, greatest(p_cost_micros, 0), 1, greatest(p_input_tokens, 0), greatest(p_output_tokens, 0), now())
  on conflict (user_id, month, feature) do update set
    cost_micros = public.ai_usage_by_feature.cost_micros + greatest(excluded.cost_micros, 0),
    calls = public.ai_usage_by_feature.calls + 1,
    input_tokens = public.ai_usage_by_feature.input_tokens + greatest(excluded.input_tokens, 0),
    output_tokens = public.ai_usage_by_feature.output_tokens + greatest(excluded.output_tokens, 0),
    updated_at = now();
end;
$$;

revoke all on function public.add_ai_feature_usage(uuid, text, text, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.add_ai_feature_usage(uuid, text, text, bigint, bigint, bigint) to service_role;
