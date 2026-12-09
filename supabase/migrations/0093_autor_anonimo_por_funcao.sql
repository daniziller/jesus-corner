-- Autor de post anônimo não sai mais do banco (C2, varredura de dez/2026).
--
-- Posts do mural (group_comments) e da sala do capítulo
-- (group_chapter_posts) ficam anônimos quando o autor sai do grupo
-- (leave_group_and_anonymize). Até aqui o app lia as tabelas direto e
-- recebia user_id e o nome real, escondendo só na tela. Estas funções
-- devolvem autor e nome nulos quando o post é anônimo e não é seu.
--
-- Esta migração só ACRESCENTA funções: pode ser aplicada antes do deploy.
-- O corte do acesso direto à coluna user_id fica na 0094, que só pode ser
-- aplicada depois que o app novo estiver publicado.

-- Mural do grupo, mais antigos primeiro. Mesma regra de leitura da policy
-- "comentarios visiveis pro grupo" (is_group_member).
create or replace function public.get_group_comments(target_group_id uuid)
returns table (
  id uuid, user_id uuid, author_name text, anonymous boolean, body text,
  created_at timestamptz, pinned boolean, pinned_at timestamptz,
  like_count integer, liked_by_me boolean, is_mine boolean
)
language sql stable security definer set search_path = public as $$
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
  order by c.created_at asc;
$$;

-- Respostas da sala do capítulo, mais novas primeiro. Mesma regra da policy
-- "sala aberta so pra quem leu" (membro e capítulo concluído).
create or replace function public.get_chapter_room_posts(target_group_id uuid, target_book text, target_chapter integer)
returns table (
  id uuid, user_id uuid, author_name text, anonymous boolean, body text,
  quote_text text, quote_ref text, created_at timestamptz,
  amen_count integer, amen_by_me boolean, is_mine boolean
)
language sql stable security definer set search_path = public as $$
  select
    cp.id,
    case when cp.anonymous and cp.user_id is distinct from auth.uid() then null else cp.user_id end,
    case when cp.anonymous and cp.user_id is distinct from auth.uid() then null else p.name end,
    cp.anonymous, cp.body, cp.quote_text, cp.quote_ref, cp.created_at,
    (select count(*)::int from public.group_post_amens a where a.post_id = cp.id),
    exists (select 1 from public.group_post_amens a where a.post_id = cp.id and a.user_id = auth.uid()),
    cp.user_id = auth.uid()
  from public.group_chapter_posts cp
  left join public.profiles p on p.user_id = cp.user_id
  where cp.group_id = target_group_id and cp.book = target_book and cp.chapter = target_chapter
    and public.is_group_member(target_group_id)
    and public.has_completed_chapter(target_book, target_chapter)
  order by cp.created_at desc;
$$;

-- Ids dos meus pedidos de oração (antes: select filtrando por user_id).
create or replace function public.get_my_prayer_request_ids()
returns setof uuid
language sql stable security definer set search_path = public as $$
  select r.id from public.group_prayer_requests r where r.user_id = auth.uid();
$$;

-- Quantos recados a pessoa denunciada escreveu no mural — tela de denúncia
-- do moderador. Só moderador do grupo; não conta os anônimos.
create or replace function public.count_member_comments(target_group_id uuid, target_user_id uuid)
returns integer
language sql stable security definer set search_path = public as $$
  select case when public.is_group_moderator(target_group_id) then
    (select count(*)::int from public.group_comments c
      where c.group_id = target_group_id and c.user_id = target_user_id and not c.anonymous)
  else null end;
$$;

revoke all on function public.get_group_comments(uuid) from public, anon;
revoke all on function public.get_chapter_room_posts(uuid, text, integer) from public, anon;
revoke all on function public.get_my_prayer_request_ids() from public, anon;
revoke all on function public.count_member_comments(uuid, uuid) from public, anon;
grant execute on function public.get_group_comments(uuid) to authenticated;
grant execute on function public.get_chapter_room_posts(uuid, text, integer) to authenticated;
grant execute on function public.get_my_prayer_request_ids() to authenticated;
grant execute on function public.count_member_comments(uuid, uuid) to authenticated;

-- Denunciar post anônimo: o app não sabe mais quem escreveu, então manda
-- p_reported_user_id nulo e o servidor usa o autor real da mensagem. Com
-- id informado, continua tendo de bater com o autor real.
create or replace function public.report_group_message(target_group_id uuid, p_message_kind text, p_message_id uuid, p_reported_user_id uuid, p_message_snapshot text, p_reason text, p_reason_detail text default null::text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  new_id uuid;
  real_author uuid;
  real_body text;
begin
  if not public.is_group_member(target_group_id) then
    raise exception 'Você precisa ser do grupo pra denunciar uma mensagem dele.';
  end if;
  if p_message_kind not in ('comment', 'chapter_post') then
    raise exception 'Tipo de mensagem inválido.';
  end if;
  if p_reason not in ('propaganda', 'cobranca', 'linguagem_agressiva', 'conteudo_improprio', 'outro') then
    raise exception 'Motivo inválido.';
  end if;

  if p_message_kind = 'comment' then
    select c.user_id, c.body into real_author, real_body
    from public.group_comments c
    where c.id = p_message_id and c.group_id = target_group_id;
  else
    select cp.user_id, cp.body into real_author, real_body
    from public.group_chapter_posts cp
    where cp.id = p_message_id and cp.group_id = target_group_id;
  end if;

  if real_author is null or (p_reported_user_id is not null and real_author <> p_reported_user_id) then
    raise exception 'Mensagem não encontrada neste grupo.';
  end if;
  if real_author = auth.uid() then
    raise exception 'Não dá pra denunciar a própria mensagem.';
  end if;

  -- p_message_snapshot fica na assinatura pra não quebrar o app, mas o que
  -- se guarda é o texto real da mensagem.
  insert into public.group_message_reports (
    group_id, message_kind, message_id, message_snapshot,
    reported_user_id, reporter_id, reason, reason_detail
  ) values (
    target_group_id, p_message_kind, p_message_id, real_body,
    real_author, auth.uid(), p_reason, nullif(trim(coalesce(p_reason_detail, '')), '')
  )
  returning id into new_id;
  return new_id;
end;
$function$;

-- "Orei": a policy de marcar intenção lia group_prayer_requests.user_id
-- numa subconsulta, e subconsulta de policy depende da permissão de coluna
-- de quem consulta — com a 0094 o "orei" pararia. Mesma regra, agora pela
-- função can_see_prayer_request (SECURITY DEFINER), lendo da tabela só id
-- e status.
drop policy if exists "marcar e so meu" on public.group_prayer_intentions;
create policy "marcar e so meu" on public.group_prayer_intentions
  for insert with check (
    auth.uid() = user_id
    and public.can_see_prayer_request(prayer_request_id)
    and exists (
      select 1 from public.group_prayer_requests r
      where r.id = group_prayer_intentions.prayer_request_id and r.status = 'open'
    )
  );
