-- 0123 — Campanhas: cada passo conta uma vez por conta.
--
-- O /api/campaign-ping somava os passos de quem chegou por um anúncio
-- (primeira abertura, 3º e 7º dia, teste grátis, assinatura) confiando no
-- aparelho para dizer o que já tinha sido contado (`counted`). Uma conta
-- logada podia repetir a chamada sem essa lista e inflar os números do
-- anúncio.
--
--   1) campaign_ping_counted: que passos esta conta já contou. NÃO guarda
--      o código do anúncio — o servidor continua sem saber de qual anúncio
--      a conta veio (isso só existe para quem marcou a caixa no cadastro,
--      account_origin). Some junto com a conta.
--
--   2) record_campaign_events_once(conta, código, passos): soma no anúncio
--      só os passos que a conta ainda não tinha contado, num comando só.
--      A assinatura conta uma vez, mensal ou anual. Só o servidor chama
--      (service_role).
--
-- Para o app: sem a 0123 o endpoint usa a função antiga (0104), como hoje.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente. Precisa da 0104.

create table if not exists public.campaign_ping_counted (
  user_id uuid not null references auth.users(id) on delete cascade,
  step text not null,
  counted_on date not null default (now() at time zone 'America/Sao_Paulo')::date,
  primary key (user_id, step)
);

alter table public.campaign_ping_counted enable row level security;
-- Sem policy: ninguém lê nem grava pelo app; só o servidor.
revoke all on public.campaign_ping_counted from anon, authenticated;

create or replace function public.record_campaign_events_once(p_user_id uuid, p_code text, p_events text[])
returns void
language plpgsql security definer set search_path = public
as $$
declare
  ok constant text[] := array['first_open', 'day3', 'day7', 'trial', 'sub_monthly', 'sub_annual'];
  ev text[];
  fresh text[];
begin
  if p_user_id is null or p_code is null or p_code !~ '^[A-Z0-9]{2,12}$' then
    return;
  end if;
  -- Anúncio que não existe (ou arquivado) não gasta o passo da conta.
  if not exists (select 1 from public.campaign_links l where l.code = p_code and l.archived_at is null) then
    return;
  end if;
  select coalesce(array_agg(distinct e), '{}') into ev from unnest(coalesce(p_events, '{}')) as e where e = any (ok);
  if cardinality(ev) = 0 then
    return;
  end if;

  -- Só o que a conta ainda não contou. A assinatura é um passo só ('sub').
  with novo as (
    insert into public.campaign_ping_counted (user_id, step)
    select distinct p_user_id, case when e like 'sub_%' then 'sub' else e end from unnest(ev) as e
    on conflict (user_id, step) do nothing
    returning step
  )
  select coalesce(array_agg(step), '{}') into fresh from novo;

  select coalesce(array_agg(e), '{}') into ev
  from unnest(ev) as e
  where (case when e like 'sub_%' then 'sub' else e end) = any (fresh);
  -- Mensal e anual na mesma chamada: conta só um.
  if 'sub_monthly' = any (ev) and 'sub_annual' = any (ev) then
    ev := array_remove(ev, 'sub_monthly');
  end if;
  if cardinality(ev) = 0 then
    return;
  end if;

  perform public.record_campaign_events(p_code, ev);
end;
$$;

revoke execute on function public.record_campaign_events_once(uuid, text, text[]) from public, anon, authenticated;
grant execute on function public.record_campaign_events_once(uuid, text, text[]) to service_role;
