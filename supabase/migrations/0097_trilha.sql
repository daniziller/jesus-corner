-- Jesus' Corner — Trilha na montanha (pontos, 12 paradas, 48 desafios;
-- src/data/trilha.js e src/gamification/trilhaMath.js).
--
-- A trilha é recalculada sempre a partir das fontes datadas que a
-- gamificação já lê; o banco só guarda o que não dá pra recalcular:
--   - quando a pessoa entrou na trilha (os pontos começam do zero aí);
--   - até que parada o parabéns já foi mostrado;
--   - se ela quer que amigos vejam o nível.
-- E, em profiles (que amigos e colegas de grupo já podem ler pela RLS
-- "profiles visiveis"), o nível visível — nulo quando a pessoa não quer
-- mostrar.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase e rode.
-- Seguro rodar mais de uma vez (idempotente).

-- { "startedAt": ISO, "celebratedLevel": n, "showToFriends": bool }
alter table public.user_data
  add column if not exists journey jsonb not null default '{}'::jsonb;

-- Nível da trilha que amigos veem (1–12), ou nulo (escondido / ainda não
-- começou). Só a própria pessoa grava (policy "dono edita o proprio
-- perfil").
alter table public.profiles
  add column if not exists trail_level smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_trail_level_range') then
    alter table public.profiles
      add constraint profiles_trail_level_range check (trail_level is null or trail_level between 1 and 12);
  end if;
end $$;
