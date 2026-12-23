-- Jesus' Corner — Campanhas separadas por rede (2026-12-23).
--
-- O mesmo anúncio roda no Meta, no TikTok e na web, e a agência quer saber
-- de onde veio cada pessoa. Cada rede ganha um código próprio, "filho" do
-- anúncio (VD01 → VD01ME, VD01TK, VD01WB). Como o filho é um código de
-- campanha como qualquer outro, todo o caminho que já existe — visita,
-- cadastro, uso do app, teste grátis, assinatura, cobranças — passa por ele
-- sem mudar nada. O relatório (api/admin/campaigns.js) junta os filhos
-- debaixo do anúncio: total e divisão por rede.
--
--   parent_code  o anúncio do qual este código é a versão de uma rede
--   channel      a rede: 'meta', 'tiktok' ou 'web'
--
-- Os dois andam juntos: ou o código é de uma rede (os dois preenchidos) ou
-- é um anúncio comum (os dois vazios). Uma rede por anúncio, no máximo.
--
-- Sem policies novas: campaign_links continua sem acesso pela API pública;
-- o painel lê e escreve pela service role.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

alter table public.campaign_links
  add column if not exists parent_code text references public.campaign_links (code) on delete cascade,
  add column if not exists channel text;

alter table public.campaign_links drop constraint if exists campaign_links_channel_check;
alter table public.campaign_links add constraint campaign_links_channel_check
  check (channel is null or channel in ('meta', 'tiktok', 'web'));

alter table public.campaign_links drop constraint if exists campaign_links_channel_parent_check;
alter table public.campaign_links add constraint campaign_links_channel_parent_check
  check ((parent_code is null) = (channel is null) and (parent_code is null or parent_code <> code));

create unique index if not exists campaign_links_parent_channel_idx
  on public.campaign_links (parent_code, channel)
  where parent_code is not null;
