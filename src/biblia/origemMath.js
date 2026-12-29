// origemMath.js — de onde a pessoa veio ao abrir um texto (ou um livro) na
// aba Bíblia, para o primeiro "‹" devolvê-la a esse lugar em vez de deixá-la
// na grade de capítulos. Regras puras; quem guarda a origem é
// JourneyScreen.jsx. Testes em scripts/test-voltar-a-origem.mjs.
//
//   null                                   — abriu pela própria aba Bíblia;
//   { kind: 'fora' }                       — outra tela (Biblioteca, anotação,
//                                            estudo, selo, Hoje…): o App volta;
//   { kind: 'busca', view, themeId }       — a busca da Bíblia, com o que
//                                            estava digitado e filtrado;
//   { kind: 'plano', blockId, passage }    — a leitura do plano, de onde uma
//                                            passagem foi aberta para ler.

export const OUTSIDE = { kind: 'fora' }

// Um pulo chegou (browseJumpTarget). `target.origin` manda quando vem
// definido (até nulo); sem ele, o pulo saiu de dentro da própria aba: da
// leitura do plano aberta (`plan`), ou de um texto que já tinha a sua origem.
export function originAfterJump(current, target, plan = null) {
  if (target?.origin !== undefined) return target.origin
  if (plan) return { kind: 'plano', blockId: plan.blockId, passage: plan.passage }
  return current ?? null
}

// Para onde vai o "‹" do texto aberto: à origem quando a pessoa chegou direto
// no texto; se ela o abriu pela grade do livro, volta para a grade.
export function readerBackGoesTo(origin, openedInText) {
  return origin && openedInText ? 'origem' : 'grade'
}
