// "Marcar como lido" no Desafio, para quem lê com o grupo: a mesma marcação
// vale na leitura do dia (o plano da pessoa) — e o "Desfazer" devolve
// exatamente o que ela mudou. Puro, testado em
// scripts/test-marcar-no-desafio.mjs.
//
// O plano pode estar RELENDO capítulos que já estavam marcados na Bíblia
// ("ler mesmo assim", planRereadMath.js). Comparar só com a Bíblia dizia
// "já estava lido", e o Hoje continuava pedindo a leitura que a pessoa
// acabou de marcar.
//
// A anotação do que foi marcado (`entry`) é de um dia, por grupo:
//   { day, newly, reread, open }
//   newly  capítulos que não estavam marcados na Bíblia;
//   reread capítulos que o plano ainda ia reler;
//   open   os que foram marcados com a leitura do dia ainda por fazer.
import { planSetOf } from '../plan/planRereadMath.js'

const list = v => (Array.isArray(v) ? v.filter(k => typeof k === 'string') : [])
const union = (a, b) => [...new Set([...a, ...b])]

function entryOf(value, day) {
  return value && value.day === day
    ? { day, newly: list(value.newly), reread: list(value.reread), open: list(value.open) }
    : { day, newly: [], reread: [], open: [] }
}

// O que marcar no plano da pessoa (`mark`) e a anotação para desfazer.
export function deskMark({ keys, completedSet, reread = [], previous = null, day, readingDone = false }) {
  const planSet = planSetOf(completedSet, reread)
  const mark = keys.filter(k => !planSet.has(k))
  const entry = entryOf(previous, day)
  return {
    mark,
    entry: {
      day,
      newly: union(entry.newly, mark.filter(k => !completedSet.has(k))),
      reread: union(entry.reread, mark.filter(k => completedSet.has(k))),
      open: union(entry.open, readingDone ? [] : mark),
    },
  }
}

// O que o "Desfazer" muda: `unmark` sai da Bíblia; `reread` continua lido e
// volta para "o que reler"; `reopenDay`: foi esta marcação que deu a
// leitura do dia por feita. `entry`: o que sobra anotado (null = nada).
export function deskUndo({ keys, entry: saved, day }) {
  const entry = entryOf(saved, day)
  const undone = new Set(keys)
  const keep = arr => arr.filter(k => !undone.has(k))
  const rest = { day, newly: keep(entry.newly), reread: keep(entry.reread), open: keep(entry.open) }
  return {
    unmark: entry.newly.filter(k => undone.has(k)),
    reread: entry.reread.filter(k => undone.has(k)),
    reopenDay: entry.open.some(k => undone.has(k)),
    entry: rest.newly.length || rest.reread.length ? rest : null,
  }
}
