-- Limite de 4 estudos por mês contado por geração (pedido dela,
-- 2026-12-09). Antes, api/generate-theme-plan.js e api/generate-study.js
-- contavam os estudos criados no mês olhando a lista SALVA da pessoa
-- (user_data.theme_plans e ai_studies): quem apagava um estudo e criava
-- outro ganhava a vaga de volta. Agora toda geração que deu certo gasta
-- uma vaga — inclusive "Refazer" e propostas que nunca foram salvas — e a
-- conta fica aqui, onde apagar estudo não mexe.
--
-- Mesmo modelo de 0079_limite_ia.sql: uma linha por pessoa por mês
-- (aaaa-mm, no fuso de Brasília — ver src/studies/studyGenerationQuota.js),
-- só o service role soma (RPC add_study_generation, soma atômica: duas
-- gerações ao mesmo tempo nunca perdem uma à outra), e a pessoa pode LER a
-- própria linha — é assim que o app mostra quantas vagas restam.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase e rode.
-- Idempotente.

create table if not exists public.study_generations_monthly (
  user_id uuid not null references auth.users (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  generated integer not null default 0 check (generated >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);

alter table public.study_generations_monthly enable row level security;

drop policy if exists "cada um le as proprias geracoes de estudo" on public.study_generations_monthly;
create policy "cada um le as proprias geracoes de estudo" on public.study_generations_monthly
  for select to authenticated using (auth.uid() = user_id);

-- Soma uma geração e devolve o total do mês.
create or replace function public.add_study_generation(p_user_id uuid, p_month text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
begin
  insert into public.study_generations_monthly (user_id, month, generated, updated_at)
  values (p_user_id, p_month, 1, now())
  on conflict (user_id, month) do update set
    generated = public.study_generations_monthly.generated + 1,
    updated_at = now()
  returning generated into v_total;
  return v_total;
end;
$$;

-- Ninguém do lado do app soma (nem desconta) geração: só o service role,
-- dos endpoints.
revoke all on function public.add_study_generation(uuid, text) from public, anon, authenticated;
grant execute on function public.add_study_generation(uuid, text) to service_role;
