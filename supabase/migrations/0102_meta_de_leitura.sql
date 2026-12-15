-- Meta de leitura (2026-12-15): a pessoa escolhe em quanto tempo quer ler a
-- Bíblia e o app calcula a leitura de cada dia.
--
-- 1) user_data.reading_goal guarda a meta escolhida:
--    { "preset": "y1", "days": 365, "setKey": "2026-12-15", "endKey": "2027-12-14" }
--    null = sem meta.
-- 2) reading_minutes passa a aceitar até 600 (10 horas). O teto de 60 vinha
--    do stepper do Ajustar; uma meta curta (ex.: 90 dias) pede mais que isso
--    nos dias mais longos.
alter table public.user_data
  add column if not exists reading_goal jsonb;

alter table public.user_data
  drop constraint if exists user_data_reading_minutes_check;

alter table public.user_data
  add constraint user_data_reading_minutes_check
  check (reading_minutes is null or reading_minutes between 0 and 600);
