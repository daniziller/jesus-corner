-- Cache de IA compartilhado (S1 da varredura).
--
-- O resumo da leitura, as sugestões de pergunta e a pergunta da semana são
-- iguais para todo mundo que abre o mesmo trecho no mesmo idioma: entra só
-- o texto bíblico, nada da pessoa. Até aqui o único cache era o da borda
-- da Vercel, que não vale para pedidos com login — então cada assinante
-- gerava (e pagava, no próprio limite mensal) a mesma resposta de novo.
--
-- Mesmo modelo de chapter_contexts (0060): gera uma vez por
-- tipo + trecho + idioma e guarda para sempre. Para gerar de novo depois de
-- mudar um prompt, apague as linhas daquele `kind`.
--
-- Diferente de chapter_contexts, a leitura NÃO é pública: o conteúdo é do
-- Premium. Só o servidor (service role) lê e grava; o app nunca toca na
-- tabela.

create table if not exists public.ai_shared_cache (
  kind text not null check (kind in ('reading-summary', 'passage-questions', 'weekly-question')),
  key text not null check (char_length(key) between 1 and 200),
  lang text not null check (lang in ('pt', 'en')),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (kind, key, lang)
);

alter table public.ai_shared_cache enable row level security;
-- Sem policies: a service role ignora RLS; anon e authenticated não veem nada.
revoke all on table public.ai_shared_cache from anon, authenticated;
