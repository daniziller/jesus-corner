# Conta de marketing "Aurora"

Conta da equipe de marketing para tirar imagens do app, com progresso, amigos e
Comunidade fictícios. **Nada aqui é migração**: os scripts rodam à mão no SQL
Editor do Supabase e não entram no `supabase db push`.

- Conta: `info@jesuscorner.app` (nome Aurora, Premium grátis sem prazo). A
  senha não fica no repositório.
- Amigos fictícios: Gabriel Souza, Mariana Lima, Lucas Oliveira, Beatriz
  Santos, Rafael Costa e Juliana Alves. São contas reais no banco, com ids
  `a0f0a0f0-0000-4000-8000-00000000000N`, e-mails `@ficticio.invalid` (um
  domínio que não existe, então nunca recebem e-mail), sem consentimento de
  e-mail, sem nome de usuário e marcadas com `marketing_fake: true`. Ninguém
  além da Aurora e dos outros fictícios vê o que eles publicam. Elas entram
  na contagem de usuários do painel admin.
- Fotos dos amigos: retratos gerados por IA (pessoas que não existem), em
  `avatars/`. Estão no bucket `avatars` do Supabase como
  `<id>/avatar-mkt.jpg`, e `profiles.avatar_url` aponta para elas. Os scripts
  1 e 2 não mexem nisso, então as fotos continuam depois de rodar de novo.
- Foto da Aurora: também gerada por IA, em `avatars/00-aurora.jpg`, no bucket
  como `9926f2a3-fd48-4133-9837-d2051b6d4bba/avatar-mkt.jpg`. O script 3 não
  mexe nela, porque a conta da Aurora continua existindo.

## Scripts

1. `aurora-1-progresso.sql`: Gênesis a Números 8 lidos (125 capítulos), 75
   dias de rotina com sequência de 18 dias, hoje com a oração feita e a
   leitura por fazer, tempo por passo, destaques, reflexões e duas anotações
   de pregação.
2. `aurora-2-comunidade.sql`: amizades, atividade dos amigos, o grupo "Jovens
   da Fé" (Aurora moderadora) com aviso fixado, mural, salas de Números 6 e
   Levítico 19, pedidos de oração com orações e comentários, um pedido
   respondido e o desafio "Números em 30 dias".
3. `aurora-3-apagar-tudo.sql`: apaga as contas fictícias, o grupo e todo o
   progresso fictício da Aurora. A conta dela continua existindo, vazia.

As datas são contadas a partir do dia em que o script roda. Depois de alguns
dias a sequência quebra e as datas ficam velhas: rode de novo os scripts 1 e 2
(nessa ordem) antes de uma nova sessão de fotos. As 6 contas fictícias precisam
já existir; o script 3 as apaga.

O script 3 não apaga as fotos do armazenamento (o Supabase não deixa apagar
arquivos por SQL). Depois de rodá-lo, apague à mão as pastas
`a0f0a0f0-0000-4000-8000-00000000000N` em Storage → avatars, no painel do
Supabase.
