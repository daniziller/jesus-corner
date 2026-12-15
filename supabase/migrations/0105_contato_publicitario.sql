-- Jesus' Corner — Contato publicitário (2026-12-15).
--
-- A agência que cuida da divulgação pediu uma lista, separada do relatório
-- de Campanhas, com nome, e-mail e telefone APENAS de quem autorizou
-- receber esse contato, respeitando o canal escolhido (telefone opcional).
--
-- Duas finalidades novas no registro de consentimento, uma por canal —
-- opcionais, desmarcadas no cadastro, e a pessoa liga/desliga em
-- Privacidade:
--
--   ad_contact_email   contato da equipe de divulgação por e-mail
--   ad_contact_phone   contato por WhatsApp ou telefone
--
-- O telefone não existia no app: fica numa tabela própria, só de quem
-- escolheu esse canal. Desligar o canal apaga o número
-- (api/record-consent.js); apagar a conta apaga a linha (on delete cascade).
--
-- Quem lê a lista: api/admin/campaigns.js (op 'contacts'), pela service
-- role, só para admin e para os e-mails em CAMPAIGN_CONTACT_VIEWER_EMAILS.
-- A lista não leva o código do anúncio de ninguém.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

alter table public.consents drop constraint if exists consents_purpose_check;
alter table public.consents add constraint consents_purpose_check check (purpose in (
  'terms', 'sensitive_data', 'adult', 'marketing_email', 'public_profile', 'ai_processing', 'weekly_email',
  'campaign_measurement', 'ad_contact_email', 'ad_contact_phone'
));

create table if not exists public.ad_contact_phones (
  user_id uuid primary key references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+?[0-9]{10,15}$'),
  updated_at timestamptz not null default now()
);

alter table public.ad_contact_phones enable row level security;

-- A pessoa vê o próprio número (tela Privacidade). Gravar e apagar é só
-- pelo servidor, junto com o registro de consentimento.
drop policy if exists "ad_contact_phones_select_own" on public.ad_contact_phones;
create policy "ad_contact_phones_select_own" on public.ad_contact_phones
  for select to authenticated using (auth.uid() = user_id);
