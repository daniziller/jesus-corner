// umaPorVez.js — quem sai de uma tela e volta enquanto algo ainda está sendo
// preparado espera o MESMO pedido, em vez de fazer outro (cada geração é
// paga e conta no limite mensal). Terminou, com sucesso ou erro, a chave
// fica livre de novo. Puro; testes em scripts/test-varredura-29-estudos.mjs.
const running = new Map()

export function umaPorVez(key, start) {
  if (!running.has(key)) {
    running.set(key, Promise.resolve().then(start).finally(() => running.delete(key)))
  }
  return running.get(key)
}
