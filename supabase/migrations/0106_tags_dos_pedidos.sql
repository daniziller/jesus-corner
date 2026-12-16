-- Jesus' Corner — tags dos pedidos de oração.
--
-- Pedido dela (2026-12-16): os pedidos dentro do plano viravam "uma lista
-- enorme". A própria pessoa cria as TAGS dela e os pedidos se separam por
-- elas (src/pedidos/tagsMath.js). As tags são só de quem criou: ficam na
-- linha da pessoa em user_data — a mesma RLS de sempre (cada conta só lê e
-- grava a própria linha) —, entram na exportação junto com o resto de
-- user_data e saem com a conta. Nada muda em group_prayer_requests nem nas
-- leituras dos pedidos: quem fez o pedido não vê a tag que outra pessoa
-- pôs nele.
--
-- { "tags": [{ "id": "...", "name": "Família" }], "byRequest": { "<id do pedido>": "<id da tag>" } }
--
-- Ordem: rodar ANTES de publicar o cliente que grava as tags.
-- Seguro rodar mais de uma vez (idempotente).

alter table public.user_data
  add column if not exists prayer_tags jsonb not null default '{}'::jsonb;
