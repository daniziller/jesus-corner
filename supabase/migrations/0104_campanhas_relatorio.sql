-- Jesus' Corner — Campanhas, relatório completo (2026-12-15).
--
-- A agência pediu o caminho inteiro de quem chega por um anúncio, por dia:
-- visitas, cadastros iniciados e concluídos, primeira abertura do app,
-- volta no 3º e no 7º dia, testes grátis, assinaturas novas (mensal e
-- anual), renovações, cancelamentos e receita (recebida e reembolsada).
--
-- Duas peças novas:
--
--   campaign_daily   ganha contadores para os passos que o app consegue
--                    contar sem ligar nada à conta (como já fazia com
--                    visitas e cadastros): são somas por anúncio e por dia.
--
--   billing_events   um livro de pagamentos: uma linha por cobrança,
--                    renovação, cancelamento ou reembolso, com valor e
--                    plano. Antes o banco só guardava o ESTADO da
--                    assinatura (a última situação), então não dava para
--                    contar renovações nem somar receita.
--                    Quem escreve: api/billing-reconcile.js (Stripe),
--                    api/google-play-rtdn.js, api/apple-server-notifications.js
--                    e as duas confirmações de compra das lojas.
--
-- O relatório liga billing_events ao anúncio pela conta
-- (account_origin.campaign_code) — só de quem autorizou no cadastro.
--
-- Sem policies: ninguém lê nem escreve pela API pública; o painel lê pela
-- service role (api/admin/campaigns.js).
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

alter table public.campaign_daily
  add column if not exists signup_starts integer not null default 0 check (signup_starts >= 0),
  add column if not exists first_opens   integer not null default 0 check (first_opens >= 0),
  add column if not exists day3          integer not null default 0 check (day3 >= 0),
  add column if not exists day7          integer not null default 0 check (day7 >= 0),
  add column if not exists trials        integer not null default 0 check (trials >= 0),
  add column if not exists subs_monthly  integer not null default 0 check (subs_monthly >= 0),
  add column if not exists subs_annual   integer not null default 0 check (subs_annual >= 0);

-- Cadastro iniciado: o app chama quando a tela de cadastro abre para quem
-- chegou por um link de anúncio (uma vez por aparelho e por código). Como a
-- visita: sem conta, sem identificação, e a função não devolve nada.
create or replace function public.record_campaign_signup_start(p_code text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_code is null or p_code !~ '^[A-Z0-9]{2,12}$' then
    return;
  end if;
  insert into public.campaign_daily (code, day, signup_starts)
  select l.code, (now() at time zone 'America/Sao_Paulo')::date, 1
  from public.campaign_links l
  where l.code = p_code and l.archived_at is null
  on conflict (code, day) do update set signup_starts = public.campaign_daily.signup_starts + 1;
end;
$$;

revoke execute on function public.record_campaign_signup_start(text) from public;
grant execute on function public.record_campaign_signup_start(text) to anon, authenticated;

-- O código existe e está ativo? O site e o app perguntam antes de aceitar um
-- código que veio de uma UTM (utm_content/utm_campaign), que pode ser de
-- qualquer outra coisa. Só responde sim ou não.
create or replace function public.campaign_code_active(p_code text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.campaign_links l
    where l.code = p_code and l.archived_at is null
  );
$$;

revoke execute on function public.campaign_code_active(text) from public;
grant execute on function public.campaign_code_active(text) to anon, authenticated;

-- Os outros passos: só o servidor soma (api/campaign-ping.js, pela service
-- role), depois de conferir na conta de quem chamou que cada passo aconteceu
-- de verdade. É uma soma: não guarda de quem foi. Recebe todos os passos de
-- uma vez e soma num único comando — ou entram todos, ou nenhum (um erro no
-- meio não deixa metade somada para contar de novo na tentativa seguinte).
create or replace function public.record_campaign_events(p_code text, p_events text[])
returns void
language plpgsql security definer set search_path = public
as $$
declare
  ok constant text[] := array['first_open', 'day3', 'day7', 'trial', 'sub_monthly', 'sub_annual'];
  ev text[];
begin
  if p_code is null or p_code !~ '^[A-Z0-9]{2,12}$' then
    return;
  end if;
  -- Cada passo no máximo uma vez por chamada, e só os conhecidos.
  select coalesce(array_agg(distinct e), '{}') into ev from unnest(coalesce(p_events, '{}')) as e where e = any (ok);
  if cardinality(ev) = 0 then
    return;
  end if;
  insert into public.campaign_daily (code, day, first_opens, day3, day7, trials, subs_monthly, subs_annual)
  select l.code, (now() at time zone 'America/Sao_Paulo')::date,
    ('first_open' = any (ev))::int, ('day3' = any (ev))::int, ('day7' = any (ev))::int,
    ('trial' = any (ev))::int, ('sub_monthly' = any (ev))::int, ('sub_annual' = any (ev))::int
  from public.campaign_links l
  where l.code = p_code and l.archived_at is null
  on conflict (code, day) do update set
    first_opens  = public.campaign_daily.first_opens  + excluded.first_opens,
    day3         = public.campaign_daily.day3         + excluded.day3,
    day7         = public.campaign_daily.day7         + excluded.day7,
    trials       = public.campaign_daily.trials       + excluded.trials,
    subs_monthly = public.campaign_daily.subs_monthly + excluded.subs_monthly,
    subs_annual  = public.campaign_daily.subs_annual  + excluded.subs_annual;
end;
$$;

revoke execute on function public.record_campaign_events(text, text[]) from public, anon, authenticated;
grant execute on function public.record_campaign_events(text, text[]) to service_role;

-- ── Livro de pagamentos ─────────────────────────────────────────────────
--
--   kind     'new'      primeira cobrança de uma assinatura
--            'renewal'  cobrança de renovação
--            'cancel'   a pessoa cancelou (a renovação foi desligada)
--            'refund'   reembolso
--            'switch'   troca de plano no Stripe: a assinatura antiga é
--                       encerrada para entrar a nova. Não é cancelamento e
--                       não entra no relatório; a linha existe para o aviso
--                       de encerramento não virar um 'cancel'.
--   amount_cents  o valor cobrado (new/renewal) ou devolvido (refund), em
--                 centavos, sempre positivo. No Stripe é o valor pago de
--                 verdade; nas lojas é o preço que o cliente pagou, antes
--                 da taxa da loja.
--   event_key     identifica o fato na origem (a fatura do Stripe, o pedido
--                 da Play, a transação da Apple): o mesmo aviso entregue
--                 duas vezes não vira duas linhas.
--
-- Apagar a conta NÃO apaga a linha: ela fica sem dono (user_id nulo) e
-- continua na soma da receita como "origem não identificada". Sem a conta,
-- sobra só valor, plano e data — o que a contabilidade precisa guardar.
create table if not exists public.billing_events (
  id bigint generated always as identity primary key,
  event_key text not null unique,
  user_id uuid references auth.users (id) on delete set null,
  provider text not null check (provider in ('stripe', 'google_play', 'apple')),
  kind text not null check (kind in ('new', 'renewal', 'cancel', 'refund', 'switch')),
  plan text check (plan in ('monthly', 'annual')),
  amount_cents integer not null default 0 check (amount_cents >= 0),
  currency text check (currency is null or currency ~ '^[a-z]{3}$'),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists billing_events_occurred_at_idx on public.billing_events (occurred_at);
create index if not exists billing_events_user_id_idx on public.billing_events (user_id);

alter table public.billing_events enable row level security;

-- Até onde a conferência com o Stripe já leu (api/billing-reconcile.js).
create table if not exists public.billing_sync_state (
  provider text primary key,
  synced_until timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.billing_sync_state enable row level security;

-- Testes grátis por dia (todas as contas), para a linha "origem não
-- identificada" do relatório: o total do dia menos o que veio de anúncio.
create or replace function public.admin_trials_by_day(p_since date default null)
returns table (day date, count bigint)
language sql security definer set search_path = public
as $$
  select (t.started_at at time zone 'America/Sao_Paulo')::date as day, count(*)
  from public.premium_trials t
  where p_since is null or (t.started_at at time zone 'America/Sao_Paulo')::date >= p_since
  group by 1
  order by 1;
$$;

revoke execute on function public.admin_trials_by_day(date) from public, anon, authenticated;
grant execute on function public.admin_trials_by_day(date) to service_role;

-- Contas criadas por dia, no fuso de Brasília e sem limite de dias (a
-- admin_new_users_by_day de 0020 conta em UTC e pede um número de dias).
create or replace function public.admin_signups_by_day(p_since date default null)
returns table (day date, count bigint)
language sql security definer set search_path = public
as $$
  select (u.created_at at time zone 'America/Sao_Paulo')::date as day, count(*)
  from auth.users u
  where p_since is null or (u.created_at at time zone 'America/Sao_Paulo')::date >= p_since
  group by 1
  order by 1;
$$;

revoke execute on function public.admin_signups_by_day(date) from public, anon, authenticated;
grant execute on function public.admin_signups_by_day(date) to service_role;
