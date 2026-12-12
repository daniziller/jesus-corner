-- Jesus' Corner — de onde vem cada conta (site, app da Play, app do iPhone).
--
-- Pedido de 2026-12-12: o painel do admin mostra contas e assinantes, mas
-- não dizia por qual caminho a pessoa chegou (uma conta criada pelo app da
-- Play não aparecia como tal). O número de downloads de verdade só existe
-- no Play Console e no App Store Connect; aqui fica o que o app consegue
-- saber: em que lugar a conta foi usada pela primeira vez e pela última.
--
--   signup_platform  onde a conta abriu o app pela primeira vez depois de
--                    criada: 'web' (site/navegador, inclusive o atalho
--                    instalado pelo navegador), 'google_play' (app da Play),
--                    'app_store' (app do iPhone). 'unknown' para as contas
--                    que já existiam antes desta migração.
--   last_platform    onde abriu por último; last_seen_at, quando.
--
-- Tabela à parte (não em profiles, que amigos podem ler): só o service role
-- lê (painel do admin, exportação de dados). Escrita só pela RPC
-- record_account_platform, que o app chama ao abrir com a conta entrada.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

create table if not exists public.account_origin (
  user_id uuid primary key references auth.users (id) on delete cascade,
  signup_platform text not null check (signup_platform in ('web', 'google_play', 'app_store', 'unknown')),
  last_platform text check (last_platform in ('web', 'google_play', 'app_store')),
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.account_origin enable row level security;
-- Sem policies: ninguém lê nem escreve pela API; só o service role e a RPC.

-- Contas que já existiam: a origem não foi registrada na época. Quem assina
-- por uma loja veio, com certeza, pelo app daquela loja; o resto fica como
-- 'unknown'.
insert into public.account_origin (user_id, signup_platform)
select u.id,
  case
    when exists (select 1 from public.subscriptions s where s.user_id = u.id and s.billing_provider = 'google_play') then 'google_play'
    when exists (select 1 from public.subscriptions s where s.user_id = u.id and s.billing_provider = 'apple') then 'app_store'
    else 'unknown'
  end
from auth.users u
on conflict (user_id) do nothing;

create or replace function public.record_account_platform(p_platform text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or p_platform is null or p_platform not in ('web', 'google_play', 'app_store') then
    return;
  end if;
  insert into public.account_origin (user_id, signup_platform, last_platform, last_seen_at)
  values (uid, p_platform, p_platform, now())
  on conflict (user_id) do update
    set last_platform = excluded.last_platform,
        last_seen_at = excluded.last_seen_at;
end;
$$;

revoke execute on function public.record_account_platform(text) from public, anon;
grant execute on function public.record_account_platform(text) to authenticated;
