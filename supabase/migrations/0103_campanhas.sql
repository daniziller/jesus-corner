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
-- Escrita: só pelas duas funções do fim do arquivo (visita, pelo site;
-- cadastro, pelo servidor).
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

-- ── Passo 2: como os números chegam ─────────────────────────────────────
--
-- Visitas: o site chama record_campaign_visit quando alguém chega por um
-- link de anúncio (uma vez por visita). Sem conta, sem identificação: só
-- soma 1 no dia. Código não cadastrado ou arquivado não soma nada — e a
-- função não devolve nada, então não dá para descobrir códigos por ela.
create or replace function public.record_campaign_visit(p_code text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_code is null or p_code !~ '^[A-Z0-9]{2,12}$' then
    return;
  end if;
  insert into public.campaign_daily (code, day, visits)
  select l.code, (now() at time zone 'America/Sao_Paulo')::date, 1
  from public.campaign_links l
  where l.code = p_code and l.archived_at is null
  on conflict (code, day) do update set visits = public.campaign_daily.visits + 1;
end;
$$;

revoke execute on function public.record_campaign_visit(text) from public;
grant execute on function public.record_campaign_visit(text) to anon, authenticated;

-- Cadastros: só o servidor soma (api/record-consent.js, pela service
-- role), uma vez por conta nova que chegou por um link. É uma soma: não
-- guarda de quem foi.
create or replace function public.record_campaign_signup(p_code text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_code is null or p_code !~ '^[A-Z0-9]{2,12}$' then
    return;
  end if;
  insert into public.campaign_daily (code, day, signups)
  select l.code, (now() at time zone 'America/Sao_Paulo')::date, 1
  from public.campaign_links l
  where l.code = p_code and l.archived_at is null
  on conflict (code, day) do update set signups = public.campaign_daily.signups + 1;
end;
$$;

revoke execute on function public.record_campaign_signup(text) from public, anon, authenticated;
grant execute on function public.record_campaign_signup(text) to service_role;

-- A autorização para guardar o código NA CONTA é uma finalidade própria no
-- registro de consentimento (data, versão da política, origem — como as
-- outras). Opcional, desmarcada no cadastro; retirar em Privacidade apaga o
-- código da conta.
alter table public.consents drop constraint if exists consents_purpose_check;
alter table public.consents add constraint consents_purpose_check check (purpose in (
  'terms', 'sensitive_data', 'adult', 'marketing_email', 'public_profile', 'ai_processing', 'weekly_email',
  'campaign_measurement'
));
