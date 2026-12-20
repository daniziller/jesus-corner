-- 0118 — Ajustes da Comunidade (revisão de 2026-12-20).
--
-- 1) get_group_comments: a 0117 passou a devolver só os 300 recados mais
--    recentes, e um recado FIXADO mais antigo que isso sumia da conversa.
--    Agora os fixados (no máximo 3) entram sempre; o resto continua sendo
--    os mais recentes. Mesma assinatura e mesma ordem de saída.
--
-- 2) add_challenge_progress: soma capítulos lidos ao progresso da pessoa
--    num desafio de livros, numa instrução só. O app lia a lista, juntava e
--    gravava de volta; dois capítulos marcados em seguida liam a mesma
--    lista e um deles se perdia. SECURITY INVOKER: vale a RLS de sempre
--    (cada um só atualiza a própria linha). Só conta capítulo de livro do
--    desafio, e só com o desafio em andamento.
--
-- 3) enforce_single_group_challenge (0112) é função de gatilho: ninguém
--    precisa poder chamá-la direto (apontado pela auditoria do Supabase).
--
-- Para o app: nada muda de formato. Sem a 0118 o app continua funcionando
-- (o progresso do desafio cai no jeito antigo).
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

-- ── 1) Recados: fixados sempre, depois os mais recentes ─────────────────
create or replace function public.get_group_comments(target_group_id uuid)
returns table(id uuid, user_id uuid, author_name text, anonymous boolean, body text, created_at timestamp with time zone, pinned boolean, pinned_at timestamp with time zone, like_count integer, liked_by_me boolean, is_mine boolean)
language sql
stable security definer
set search_path to 'public'
as $function$
  select * from (
    select
      c.id,
      case when c.anonymous and c.user_id is distinct from auth.uid() then null else c.user_id end,
      case when c.anonymous and c.user_id is distinct from auth.uid() then null else p.name end,
      c.anonymous, c.body, c.created_at, c.pinned, c.pinned_at,
      (select count(*)::int from public.group_comment_likes l where l.comment_id = c.id),
      exists (select 1 from public.group_comment_likes l where l.comment_id = c.id and l.user_id = auth.uid()),
      c.user_id = auth.uid()
    from public.group_comments c
    left join public.profiles p on p.user_id = c.user_id
    where c.group_id = target_group_id
      and public.is_group_member(target_group_id)
      and not public.is_blocked_between(auth.uid(), c.user_id)
    order by c.pinned desc, c.created_at desc
    limit 300
  ) recentes
  order by recentes.created_at asc;
$function$;

revoke all on function public.get_group_comments(uuid) from public, anon;
grant execute on function public.get_group_comments(uuid) to authenticated;

-- ── 2) Progresso do desafio, sem perder capítulo ────────────────────────
create or replace function public.add_challenge_progress(p_challenge_id uuid, p_keys text[])
returns void
language sql
security invoker
set search_path = public
as $$
  update public.reading_challenge_progress pr
  set completed_keys = (
    select coalesce(array_agg(distinct k), '{}')
    from unnest(
      pr.completed_keys || array(
        select n from unnest(p_keys[1:1500]) as n
        where n ~ '^.+:[0-9]+$'
          and regexp_replace(n, ':[0-9]+$', '') = any (c.books)
      )
    ) as k
  )
  from public.reading_challenges c
  where pr.challenge_id = p_challenge_id
    and pr.user_id = auth.uid()
    and c.id = pr.challenge_id
    and c.completed_at is null
    and c.ends_at > now();
$$;

revoke all on function public.add_challenge_progress(uuid, text[]) from public, anon;
grant execute on function public.add_challenge_progress(uuid, text[]) to authenticated;

-- ── 3) Função de gatilho não é para ser chamada direto ──────────────────
revoke all on function public.enforce_single_group_challenge() from public, anon, authenticated;
