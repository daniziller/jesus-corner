// notasPendentesMath.js — a parte pura do que a pessoa escreveu e a conta
// ainda não confirmou (Reflexão, frase do dia, fim do livro, notas da
// leitura). O texto fica no aparelho como uma "mudança" por chave (dia,
// capítulo, livro) e, ao ser enviado, SOMA ao que estiver guardado: nunca
// troca um texto mais novo escrito noutro aparelho, nem repete o que já
// chegou (a gravação pode ter dado certo e só a resposta ter se perdido).
//
// Uma mudança: { visit, kind, at, ... }
//   visit  — a visita à tela que a escreveu (a mesma visita troca a sua);
//   'text' — { known, text }: um texto só. `known`: o que esta visita sabe
//            que já esteve guardado — só isso ela pode trocar;
//   'day'  — { blocks: [{ question, known, text }] }: as perguntas do dia;
//   'book' — { questions, known: [{ answers, free }], answers, free };
//   'set'  — { text, ifEmpty, when }: a frase fixada no Hoje, que é uma só:
//            troca a de antes (`ifEmpty`: só se não houver nenhuma), a não
//            ser que outra tenha sido fixada depois de `when`.
import { blockIndex, mergeDayNote } from '../passos/reflexaoMath.js'
import { reflectionAnswersOf, reflectionEntry } from '../biblia/bookRecapMath.js'
import { noteTextOf, noteUpdatedAtOf } from './noteKeys.js'

const MAX_KNOWN = 30
const str = v => String(v ?? '')

// Sem repetir, com o mais novo no fim; o primeiro (o que a tela carregou)
// nunca sai da lista.
function addKnown(list, more) {
  const seen = new Map()
  for (const v of [...(list ?? []), ...(more ?? [])]) {
    const key = JSON.stringify(v)
    seen.delete(key)
    seen.set(key, v)
  }
  const all = [...seen.values()]
  return all.length > MAX_KNOWN ? [all[0], ...all.slice(1 - MAX_KNOWN)] : all
}

function swapBlock(text, old, next) {
  const at = blockIndex(text, old)
  if (at < 0) return null
  const head = text.slice(0, at)
  const tail = text.slice(at + old.length)
  return next.trim() ? `${head}${next}${tail}` : [head.trimEnd(), tail.trimStart()].filter(Boolean).join('\n\n')
}

// O texto que fica guardado: `saved` é o que está na conta agora.
export function juntarTexto(saved, known, text) {
  const current = str(saved)
  const mine = str(text)
  const olds = (known ?? []).map(str)
  if (current === mine || olds.includes(current)) return mine
  if (!current.trim()) return mine
  if (mine.trim() && mine.includes(current)) return mine
  for (const old of [...olds].reverse()) {
    if (!old.trim() || old === mine) continue
    const swapped = swapBlock(current, old, mine)
    if (swapped != null) return swapped
  }
  if (!mine.trim() || blockIndex(current, mine.trimEnd()) >= 0) return current
  return `${current.trimEnd()}\n\n${mine}`
}

function applyDay(saved, blocks) {
  let text = str(saved)
  for (const { question, known, text: answer } of blocks ?? []) {
    if (!question) continue
    const clean = str(answer).trim()
    const stored = k => k && blockIndex(text, `${question}\n${k}`) >= 0
    if (stored(clean)) continue
    const old = [...(known ?? [])].reverse().map(k => str(k).trim()).find(stored)
    text = mergeDayNote(text, old ? { [question]: old } : {}, [{ question, answer: clean }]).text
  }
  return text
}

// A entrada da conta com a mudança somada; null = a entrada sai; a mesma
// entrada = nada mudou (não grava).
export function applyChange(entry, change, nowIso) {
  const saved = noteTextOf(entry)
  if (change.kind === 'set') {
    const newer = saved.trim() && (noteUpdatedAtOf(entry) ?? '') > change.when
    if (saved === change.text || newer || (change.ifEmpty && saved.trim())) return entry ?? null
    return { ...(entry && typeof entry === 'object' ? entry : null), text: change.text, updatedAt: nowIso }
  }
  let text
  let extra = null
  if (change.kind === 'book') {
    const count = change.questions.length
    const mine = reflectionAnswersOf(entry, count)
    const old = (change.known ?? []).filter(Boolean)
    const answers = mine.answers.map((a, i) => juntarTexto(a, old.map(k => k.answers?.[i] ?? ''), change.answers?.[i] ?? ''))
    const free = juntarTexto(mine.free, old.map(k => k.free ?? ''), change.free)
    if (answers.every((a, i) => a === mine.answers[i]) && free === mine.free) return entry ?? null
    const made = reflectionEntry(change.questions, answers, free)
    text = made.text
    extra = made.extra
  } else {
    text = change.kind === 'day' ? applyDay(saved, change.blocks) : juntarTexto(saved, change.known, change.text)
    if (text === saved) return entry ?? null
  }
  if (!text.trim()) return null
  return { ...(entry && typeof entry === 'object' ? entry : null), text, updatedAt: nowIso, ...extra }
}

export function applyChanges(entry, changes, nowIso) {
  return (changes ?? []).reduce((acc, change) => applyChange(acc, change, nowIso), entry ?? null)
}

// A pessoa escreveu mais: a mudança desta visita, com o que ela já mandou
// (`tried`) contado como conhecido. `prev`: a anterior da mesma visita.
export function nextChange(prev, next) {
  if (!prev || prev.kind !== next.kind) return { ...next, known: next.kind === 'day' ? undefined : addKnown([], next.known) }
  if (next.kind === 'day') {
    const blocks = (prev.blocks ?? []).map(b => ({ ...b }))
    for (const b of next.blocks ?? []) {
      const at = blocks.findIndex(p => p.question === b.question)
      if (at < 0) blocks.push({ ...b, known: addKnown([], b.known) })
      else blocks[at] = { ...blocks[at], text: b.text, known: addKnown(blocks[at].known, b.known) }
    }
    return { ...next, blocks }
  }
  return { ...next, known: addKnown(prev.known, next.known) }
}

// Vai ser enviada agora: o que ela diz pode chegar à conta mesmo sem
// resposta, então passa a ser conhecido.
export function markTried(change) {
  if (change.kind === 'set') return change
  if (change.kind === 'day') return { ...change, blocks: change.blocks.map(b => ({ ...b, known: addKnown(b.known, [b.text]) })) }
  return { ...change, known: addKnown(change.known, [change.kind === 'book' ? { answers: change.answers, free: change.free } : change.text]) }
}

// Guarda a mudança na lista da chave: a da mesma visita é trocada; a de
// outra visita que esta já mostrava (texto conhecido) é absorvida; as
// outras ficam, e as duas vão para a conta.
export function putChange(list, change) {
  let mine = change
  const rest = []
  for (const other of list ?? []) {
    if (other.kind === change.kind && (other.visit === change.visit || change.kind === 'set')) continue
    const shown = change.kind === other.kind && change.kind !== 'day'
      && (change.known ?? []).some(k => JSON.stringify(k) === JSON.stringify(change.kind === 'book' ? { answers: other.answers, free: other.free } : other.text))
    if (shown) mine = { ...mine, known: addKnown(other.known, mine.known) }
    else rest.push(other)
  }
  return [...rest, mine]
}

// O que foi enviado sai da lista, a não ser que a pessoa tenha escrito mais
// enquanto o envio ia.
export function removeSent(list, sent) {
  const done = new Set((sent ?? []).map(c => `${c.visit}|${c.at}`))
  return (list ?? []).filter(c => !done.has(`${c.visit}|${c.at}`))
}
