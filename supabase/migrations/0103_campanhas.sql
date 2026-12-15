-- Jesus' Corner — Campanhas (2026-12-15): medir cadastros, testes grátis e
-- assinaturas que vêm de cada anúncio, sem dar acesso ao código, ao banco
-- ou ao Stripe para a agência.
--
-- Cada anúncio ganha um link com um código (https://jesuscorner.app/?c=VD01).
-- O painel (área Campanhas) mostra só totais por código — nunca nome, e-mail
-- ou qualquer dado de uma pessoa.
--
--   campaign_links   os códigos cadastrados na área Campanhas. Só código
--                    cadastrado conta; um código inventado no endereço não
--                    cria linha nenhuma.
--   campaign_daily   contadores por código e por dia: visitas ao site e
--                    cadastros. São somas, sem ligação com conta nenhuma.
--   account_origin.campaign_code
--                    o código guardado NA CONTA, só de quem autorizou no
--                    cadastro. É o que permite contar testes grátis e
--                    assinaturas por código.
--
-- Sem policies: ninguém lê nem escreve pela API pública. O painel lê pela
-- service role (api/admin/campaigns.js).
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

create table if not exists public.campaign_links (
  code text primary key check (code ~ '^[A-Z0-9]{2,12}$'),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);

alter table public.campaign_links enable row level security;

create table if not exists public.campaign_daily (
  code text not null references public.campaign_links (code) on delete cascade,
  day date not null,
  visits integer not null default 0 check (visits >= 0),
  signups integer not null default 0 check (signups >= 0),
  primary key (code, day)
);

alter table public.campaign_daily enable row level security;

alter table public.account_origin
  add column if not exists campaign_code text references public.campaign_links (code) on delete set null;

create index if not exists account_origin_campaign_code_idx
  on public.account_origin (campaign_code)
  where campaign_code is not null;
