-- Revisão de segurança (2026-12-20), parte do chat sobre o texto
-- (text_ai_chats).
--
-- O app podia gravar mensagens direto na tabela, de qualquer tamanho,
-- inclusive com role 'assistant'. As últimas 10 entram no prompt da pergunta
-- seguinte, então "respostas" forjadas de 100 mil caracteres encareciam cada
-- chamada e furavam o limite de 500 caracteres por pergunta. Agora só o
-- servidor grava: a pergunta já entrava por claim_chat_question (0095) e a
-- resposta passa a ser gravada com o service role (api/chat-about-text.js,
-- mesma revisão). A leitura da própria conversa pelo app continua igual.
--
-- ORDEM: aplicar só DEPOIS do deploy do código desta revisão. O código
-- anterior grava a resposta com a sessão da pessoa — com esta migration e o
-- código velho no ar, o chat deixa de salvar as respostas.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

drop policy if exists "usuario insere as proprias mensagens" on public.text_ai_chats;
