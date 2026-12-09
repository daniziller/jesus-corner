-- Jesus' Corner — teste grátis do Premium (3 dias, sem cartão).
--
-- Pedido de 2026-12-09: no fim do onboarding a pessoa pode escolher
-- "Começar 3 dias grátis"; o Premium fica liberado por 3 dias e no 4º dia
-- o app volta sozinho para o grátis e pergunta se ela quer assinar. Nada é
-- cobrado: não existe cartão nem assinatura de loja por trás.
--
-- Tabela separada de `subscriptions` de propósito: aquela linha é escrita
-- pelos webhooks do Stripe, do Google Play e da Apple (e pelos convites de
-- acesso grátis). Misturar um teste ali faria um webhook atrasado apagar o
-- teste, ou o teste apagar o histórico de quem já assinou. Aqui é uma linha
-- por pessoa, para sempre: a chave primária em user_id é o que garante "um
-- teste por conta" — mesmo depois de acabar, a linha fica.
--
-- Quem lê: o próprio dono (RLS, só SELECT) — o app (src/billing/trialStore.js)
-- e o servidor (api/_lib/entitlement.js, com o token da pessoa). Quem
-- escreve: só api/start-trial.js, com a service role. Sem policy de
-- INSERT/UPDATE/DELETE, pelo mesmo motivo de 0016_subscriptions.sql: um
-- teste que o próprio usuário pudesse gravar viraria Premium eterno pelo
-- devtools.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

create table if not exists public.premium_trials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  -- De onde veio (hoje só 'onboarding'); deixa o funil do admin separar
  -- depois, se surgir outra porta de entrada.
  source text not null default 'onboarding' check (source in ('onboarding')),
  check (ends_at > started_at)
);

alter table public.premium_trials enable row level security;

drop policy if exists "users can view own trial" on public.premium_trials;
create policy "users can view own trial" on public.premium_trials
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Sem policy de insert/update/delete de propósito — ver comentário acima.
