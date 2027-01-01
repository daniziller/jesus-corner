# Combinados do desenho das telas

O que foi decidido enquanto as telas eram desenhadas (página "Telas do app em
desenho", ver CLAUDE.md) e que só vale quando chegar a vez da tela ou da
montagem. Leia antes de desenhar a tela citada e risque o que já foi feito.

## Para a Biblioteca (ainda não mexer)

- **Conversas guardadas é uma categoria nova da Biblioteca.** Na tela de Perguntar
  (parte 8, Leitura), as perguntas formam uma conversa e o "Guardar" do alto
  guarda a conversa inteira, do capítulo ou do versículo. O nome dela é a
  primeira pergunta. Depois de guardada, o que a pessoa perguntar ali continua
  entrando na mesma conversa. Nasce junto com o novo desenho da Biblioteca.
- Como é hoje, para decidir na hora: a Biblioteca já tem o tipo "Perguntas"
  (`src/screens/PerguntasScreen.jsx`), que lista sozinho as perguntas de
  versículo e fica só no aparelho (`src/aiChat/passageQuestionStore.js`); o
  "Salvar na Biblioteca" da resposta soma o texto à nota do capítulo
  (`saveAnswerToNote`, `src/screens/ReadingBlockView.jsx`). Decidir se a
  categoria nova substitui a "Perguntas" e guardar na conta, para não se perder
  ao trocar de celular.

## Para a montagem da Leitura

- Aviso de perguntas: a partir de 10 restantes no dia, com o número caindo; no
  limite, a tela sem o campo de escrever. São 40 por dia, somando capítulo e
  versículo.
- Corrigir `api/ask-about-passage.js`: o dia do limite vira às 21h do Brasil;
  usar a mesma conta de `api/chat-about-text.js` (meia-noite de Brasília).
- Perguntar abre com "Pergunte o que quiser." e o campo grande; as perguntas
  prontas ficam embaixo, discretas ("Se quiser uma ideia").
- Perguntar não tem "Enviar": só "Guardar" (a conversa inteira). O "Enviar" é do
  versículo: imagem ou texto, pela lista do celular, ou texto para a conversa do
  grupo naquele capítulo.
- A pergunta do capítulo passa a conferir os versículos citados, como a do
  versículo.
- Texto original: dizer a língua certa (hebraico, grego ou aramaico; hoje todo o
  Antigo Testamento aparece como hebraico), escrever o contexto curto dos 66
  livros (data, autor, língua; "por volta de" e "segundo a tradição" quando não
  há certeza) e revisar traduções que não combinam com o versículo (em Salmos
  23:4, "tribo" por vara e "arrepender-se" por consolar).

## Para os passos do plano (partes 9 a 12, em desenho)

- Dois tempos sempre à vista, os dois contando para trás e juntos: o do plano no
  alto, com o aro do dia, e o do que a pessoa faz agora no cartão preto (cada
  etapa da oração, o estudo, a reflexão). Na leitura, ele fica embaixo do
  capítulo. Pausar um pausa os dois.
- No último passo os dois são iguais: aparece só o do plano.
- Quando o tempo da etapa acaba, ela não muda sozinha: o lugar do número diz
  "Fique o quanto quiser" e o tempo do plano continua.
