-- Fecha a leitura direta da coluna user_id do mural, da sala do capítulo e
-- dos pedidos de oração (C2, varredura de dez/2026).
--
-- SÓ APLICAR DEPOIS que o app que lê pelas funções da 0093 estiver
-- publicado (e, de preferência, um dia depois, para os aparelhos com o app
-- antigo em cache se atualizarem). O app antigo lê user_id direto destas
-- tabelas e o mural e a sala ficariam vazios para ele.
--
-- O Postgres só deixa esconder uma coluna tirando o SELECT da tabela toda
-- e devolvendo coluna por coluna. As policies continuam usando user_id
-- normalmente (policy não depende da permissão de coluna de quem consulta),
-- e as funções SECURITY DEFINER rodam como dono. INSERT e DELETE não mudam.
-- Coluna nova nestas tabelas precisa de um grant select próprio. Policy de
-- OUTRA tabela que leia estas numa subconsulta só pode usar as colunas
-- liberadas aqui (por isso a 0093 refez a policy do "orei").

revoke select on public.group_comments from anon, authenticated;
grant select (id, group_id, body, created_at, pinned, pinned_at, anonymous)
  on public.group_comments to authenticated;

revoke select on public.group_chapter_posts from anon, authenticated;
grant select (id, group_id, book, chapter, body, quote_text, quote_ref, created_at, anonymous)
  on public.group_chapter_posts to authenticated;

revoke select on public.group_prayer_requests from anon, authenticated;
grant select (id, group_id, body, created_at, scope, anonymous, status, resposta, nota_resposta, respondido_em)
  on public.group_prayer_requests to authenticated;
