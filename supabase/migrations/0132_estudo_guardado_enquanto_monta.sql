-- O estudo não se perde se o celular bloquear no meio (varredura de
-- 2026-12-29, "Corrigir tudo"). Montar um estudo leva de meio minuto a
-- alguns minutos e, até aqui, o estudo pronto só existia na resposta do
-- pedido: se a tela apagasse ou a internet caísse, ele sumia — e podia já
-- ter gasto uma das 4 vagas do mês.
--
-- Agora api/generate-theme-plan.js abre uma linha aqui quando começa
-- ('building') e guarda o estudo nela quando termina ('ready'). O app busca
-- a linha quando volta. Ela também guarda a proposta enquanto a pessoa não
-- decide: sair da proposta sem salvar não joga mais o estudo fora. Salvar,
-- começar ou descartar apaga a linha; o que sobrar sai em 30 dias
-- (api/retention.js).
--
-- "Cancelar" vira 'cancelled': é assim que o servidor distingue quem
-- desistiu (para de montar e não gasta vaga) de quem só perdeu a conexão.
--
-- Quem pode o quê: só o servidor (service role) cria linhas. A pessoa lê e
-- apaga as próprias, e só pode mudar `status` e `plan` (cancelar; trocar um
-- dia da proposta). Visitante não acessa.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

create table if not exists public.study_drafts (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'building',
  scope text not null,
  format text not null default 'thematic',
  days integer not null,
  public_to_bank boolean not null default false,
  plan jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint study_drafts_status_check check (status in ('building', 'ready', 'failed', 'cancelled')),
  constraint study_drafts_plan_size check (plan is null or octet_length(plan::text) <= 200000)
);

create index if not exists study_drafts_user_idx on public.study_drafts (user_id, created_at desc);

alter table public.study_drafts enable row level security;

drop policy if exists "cada um le os proprios estudos em montagem" on public.study_drafts;
create policy "cada um le os proprios estudos em montagem" on public.study_drafts
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "cada um muda os proprios estudos em montagem" on public.study_drafts;
create policy "cada um muda os proprios estudos em montagem" on public.study_drafts
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "cada um apaga os proprios estudos em montagem" on public.study_drafts;
create policy "cada um apaga os proprios estudos em montagem" on public.study_drafts
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.study_drafts from public, anon, authenticated;
grant select, delete on public.study_drafts to authenticated;
grant update (status, plan) on public.study_drafts to authenticated;
grant select, insert, update, delete on public.study_drafts to service_role;
