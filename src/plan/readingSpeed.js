// readingSpeed.js — a velocidade de leitura (palavras por minuto) que monta
// o plano. A de sempre é WORDS_PER_MINUTE, igual para todo mundo. Com
// "Montar as leituras pelo meu ritmo" ligado (Organizar a leitura), é a da
// pessoa, medida pelo relógio da leitura.
//
// Uma fonte só: tudo o que divide a leitura em dias, diz quantos minutos um
// trecho leva ou calcula a data de término lê readingWpm() no momento da
// conta (como t() lê o idioma). App.jsx decide o valor antes de montar o
// plano. As contas da meta de um grupo não passam por aqui: são iguais para
// todos (WORDS_PER_MINUTE).
//
// Puro, sem I/O — testado em scripts/test-ritmo-no-plano.mjs.
import { WORDS_PER_MINUTE } from '../data/bibleBlocks.js'
import { estimateReadingPace } from '../reading/readingPaceMath.js'
import { dateKey } from '../utils/dateKey.js'

// Fora desta faixa a medida é quase sempre engano (tela esquecida aberta,
// texto só rolado), e o plano ficaria com dias enormes ou mínimos.
export const MIN_PLAN_WPM = 60
export const MAX_PLAN_WPM = 250

let current = WORDS_PER_MINUTE

export function readingWpm() { return current }
export function setReadingWpm(wpm) { current = wpm > 0 ? wpm : WORDS_PER_MINUTE }

// As leituras medidas antes de `todayKey`: a de hoje só vale amanhã, para o
// trecho do dia não mudar de tamanho no meio do dia.
export function samplesBefore(samples, todayKey) {
  return (samples ?? []).filter(s => !s?.at || dateKey(new Date(s.at)) < todayKey)
}

// A velocidade que monta o plano. `on`: o interruptor; `applies`: false
// quando o tamanho da leitura não é da pessoa (lendo com o grupo, plano por
// tema). Sem leituras medidas o bastante, a de sempre.
export function planReadingWpm({ on, samples, todayKey, applies = true }) {
  if (!on || !applies) return WORDS_PER_MINUTE
  const est = estimateReadingPace(samplesBefore(samples, todayKey))
  if (est.isColdStart) return WORDS_PER_MINUTE
  return Math.min(MAX_PLAN_WPM, Math.max(MIN_PLAN_WPM, Math.round(est.wordsPerMinute / 5) * 5))
}
