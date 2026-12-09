-- Meta semanal de 1 a 7 dias (decisão de 2026-12-09).
--
-- A meta passou a ser o número de dias de leitura escolhidos em "Ajustar
-- plano" (ou de estudo, pra quem só faz estudo) — ver goalWeekDays em
-- src/routine/weeklyDaysMath.js. Quem escolhe ler 1 ou 2 dias por semana
-- batia na regra antiga (3 a 7) e a gravação falhava.
--
-- Seguro rodar mais de uma vez.

alter table public.user_data
  drop constraint if exists user_data_weekly_goal_days_check;

alter table public.user_data
  add constraint user_data_weekly_goal_days_check
    check (weekly_goal_days between 1 and 7);
