-- 0122 — Leitura do grupo: desfazer "Marcar como lido" e guardar as
-- preferências na conta.
--
--   1) remove_group_goal_progress(grupo, capítulos): tira capítulos do
--      progresso PRÓPRIO da pessoa na leitura do grupo (0121). Serve para
--      desfazer um "Marcar como lido" dado por engano — o app só oferece
--      para o que foi marcado no próprio dia. Só mexe na linha de quem
--      chama; não toca na marcação pessoal da Bíblia. Devolve o que ficou.
--
--   2) user_data.group_reading_prefs: por grupo, se a pessoa preferiu
--      manter a leitura do grupo separada do plano dela e em que dias da
--      semana lê a do grupo — { "<grupo>": { "separate": true,
--      "days": [seg..dom] } }. Antes ficava só no aparelho: trocar de
--      celular fazia o app perguntar de novo. A linha é da própria pessoa
--      (RLS de user_data, 0001).
--
-- Para o app: sem a 0122 o "Desfazer" não aparece e as preferências
-- continuam só no aparelho (o app ignora a falta da função e da coluna).
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente. Precisa da 0121.

-- ── 1) Desfazer capítulos marcados ──────────────────────────────────────
create or replace function public.remove_group_goal_progress(p_group_id uuid, p_keys text[])
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_result text[];
begin
  if v_user is null then
    raise exception 'Você precisa estar logado.';
  end if;

  update public.group_reading_goal_progress as pr
    set completed_keys = (
          select coalesce(array_agg(k), '{}')
          from unnest(pr.completed_keys) as k
          where not (k = any ((coalesce(p_keys, '{}'::text[]))[1:1500]))
        ),
        updated_at = now()
    where pr.group_id = p_group_id and pr.user_id = v_user
    returning pr.completed_keys into v_result;

  return coalesce(v_result, '{}');
end;
$$;

revoke all on function public.remove_group_goal_progress(uuid, text[]) from public, anon;
grant execute on function public.remove_group_goal_progress(uuid, text[]) to authenticated;

-- ── 2) Preferências da leitura do grupo, na conta ───────────────────────
alter table public.user_data
  add column if not exists group_reading_prefs jsonb not null default '{}'::jsonb;
