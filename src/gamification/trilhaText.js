// trilhaText.js — os textos da Trilha que dependem de artigo/plural
// ("faltam 760 para o Vale", "Você chegou à Ponte", "Desafios do Bosque").
import { stopName, stopWith, TRILHA_LEVELS } from '../data/trilha.js'
import { formatInt } from './format.js'
import { t } from '../i18n'

const T = (k, vars, lang) => t(`trilhaTx.${k}`, vars, lang)

export function stopLabel(level, lang) {
  return stopName(level, lang)
}

export function toNextText(trilha, lang) {
  if (!trilha || trilha.level >= TRILHA_LEVELS) return T('complete', undefined, lang)
  const stop = lang === 'en' ? stopName(trilha.level + 1, 'en') : stopWith(trilha.level + 1, 'art')
  return T('toNext', { pts: formatInt(trilha.toNext, lang), stop }, lang)
}

export function challengesOfText(level, lang) {
  return T('challengesOf', { stop: lang === 'en' ? stopName(level, 'en') : stopWith(level, 'de') }, lang)
}

export function arrivedTitle(level, lang) {
  return T('arrivedTitle', { stop: lang === 'en' ? stopName(level, 'en') : stopWith(level, 'ao') }, lang)
}

export function chaptersText(n, lang) {
  return n === 1 ? T('chapterOne', undefined, lang) : T('chapterMany', { n: formatInt(n, lang) }, lang)
}

export function minutesText(n, lang) {
  return n === 1 ? T('minuteOne', undefined, lang) : T('minuteMany', { n: formatInt(n, lang) }, lang)
}
