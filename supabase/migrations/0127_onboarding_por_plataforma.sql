-- Jesus' Corner — Funil de entrada separado por plataforma (2026-12-26).
--
-- O funil do painel (seção Onboarding) mostrava que quase ninguém passava
-- da boas-vindas, mas misturava o app da Play, o do iPhone e o navegador —
-- e não dava para saber onde o problema estava. Cada evento passa a dizer
-- de onde veio:
--
--   platform  'web' | 'google_play' | 'app_store' (a mesma divisão de
--             account_origin, migration 0100). Vazio nos eventos antigos.
--
-- Sem policies novas: onboarding_events continua sem acesso pela API
-- pública; api/track-onboarding-event.js grava pela service role e o
-- painel lê do mesmo jeito.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

alter table public.onboarding_events
  add column if not exists platform text;

alter table public.onboarding_events drop constraint if exists onboarding_events_platform_check;
alter table public.onboarding_events add constraint onboarding_events_platform_check
  check (platform is null or platform in ('web', 'google_play', 'app_store'));
