// onTheGoMath.js — parte pura do áudio gravado da NAA
// (src/audio/recordedBible.js) e do modo mãos-livres
// (src/screens/HandsFreeScreen.jsx): sem React, sem rede, sem áudio.
// Testes em scripts/test-on-the-go.mjs.
import { usfmForBook } from '../data/usfmCodes.js'

// Os capítulos de uma sessão de leitura no formato da API.Bible
// ("GEN.3"). Vazio se a sessão não tem capítulos ou o livro é desconhecido.
export function chapterIdsFor(session) {
  const book = usfmForBook(session?.book) ?? usfmForBook(session?.bookEn)
  const from = Number(session?.chStart)
  const to = Number(session?.chEnd ?? session?.chStart)
  if (!book || !Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from) return []
  const ids = []
  for (let ch = from; ch <= to; ch++) ids.push(`${book}.${ch}`)
  return ids
}

// Um link guardado ainda serve se vence daqui a mais de `marginSec`
// (o link da API vale cerca de uma hora). Sem data de vencimento: não serve.
export function isLinkFresh(link, nowSec, marginSec = 120) {
  return !!link?.url && Number.isFinite(link.expiresAt) && link.expiresAt - marginSec > nowSec
}

// Progresso de 0 a 1 de uma sequência de capítulos: capítulo `index` de
// `count`, tocando em `time` de `duration` segundos.
export function chapterProgress(index, count, time, duration) {
  if (!count) return 0
  const inChapter = duration > 0 && Number.isFinite(duration) ? Math.min(1, Math.max(0, time / duration)) : 0
  return Math.min(1, (index + inChapter) / count)
}

// Aviso de uso da API.Bible (FUMS): um pedido por capítulo tocado, com o
// token que veio na resposta, um id do aparelho e um da visita.
export function fumsBeaconUrl(token, deviceId, sessionId) {
  if (!token) return null
  return `https://fums.api.bible/f3?t=${encodeURIComponent(token)}&dId=${encodeURIComponent(deviceId)}&sId=${encodeURIComponent(sessionId)}`
}

// Texto falado de uma etapa da oração (ACTS) ou da reflexão: o título, a
// orientação e os passos, sem as marcas de HTML dos cartões. Onde o cartão
// fala da tela ("um toque marca…", "escreva…"), a etapa traz
// audioDescription/audioSteps, e a voz lê esses.
export function stripHtml(text) {
  return String(text ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}
export function phaseGuidance(phase, lang) {
  if (!phase) return ''
  const pick = v => (v && typeof v === 'object' && !Array.isArray(v) ? (v[lang] ?? v.pt) : v)
  const parts = [pick(phase.title), pick(phase.audioDescription ?? phase.description), ...(pick(phase.audioSteps ?? phase.steps) ?? [])]
    .map(stripHtml)
    .filter(Boolean)
    // Já termina em pontuação (também antes de aspas: `minha."`)? Não põe outro ponto.
    .map(p => (/[.!?…:]["”'»]?$/.test(p) ? p : `${p}.`))
  return parts.join(' ')
}

// Avisar "falta um minuto" num passo cronometrado? Só se a última etapa
// começa pelo menos 45 s antes desse aviso — numa etapa final curta, o
// aviso cairia em cima da orientação dela (lida no começo da etapa).
// bounds: início de cada etapa, em segundos; total: duração do passo.
export function lastMinuteWarns(bounds, total) {
  if (!bounds?.length || total < 180) return false
  return total - 60 - bounds[bounds.length - 1] >= 45
}

// O nome da leitura para os avisos: "Gênesis 3" ou "Gênesis 3 a 5"
// ("Genesis 3 to 5").
export function readingRef(session, lang) {
  if (!session) return ''
  const book = lang === 'en' ? (session.bookEn || session.book) : session.book
  if (session.chStart == null) return book ?? ''
  const join = lang === 'en' ? 'to' : 'a'
  return session.chEnd != null && session.chEnd !== session.chStart
    ? `${book} ${session.chStart} ${join} ${session.chEnd}`
    : `${book} ${session.chStart}`
}

// Minutos falados ("1 minuto", "10 minutos" / "1 minute", "10 minutes").
export function minutesLabel(min, lang) {
  const n = Math.max(1, Math.round(min))
  if (lang === 'en') return `${n} minute${n === 1 ? '' : 's'}`
  return `${n} minuto${n === 1 ? '' : 's'}`
}

// ── Tela de começar do mãos-livres: etapas e tempo de cada uma ──────────
// A pessoa liga/desliga Oração, Leitura e Reflexão e escolhe os minutos de
// Oração e Reflexão (−/+). A Leitura dura o que a gravação de hoje dura:
// o tempo dela é uma estimativa pelas palavras dos capítulos, não ajustável.
export const HANDS_FREE_STEPS = ['prayer', 'reading', 'reflection']
export const HANDS_FREE_LIMITS = {
  // Oração ACTS tem 4 etapas e a reflexão 3: no mínimo um minuto pra cada.
  prayer: { min: 4, max: 60 },
  reflection: { min: 3, max: 60 },
}
// Ritmo da narração da NAA (palavras por minuto), pra estimar a leitura.
export const NARRATION_WPM = 150

export function clampStepMinutes(step, minutes) {
  const lim = HANDS_FREE_LIMITS[step]
  const n = Math.round(Number(minutes))
  if (!lim) return null
  if (!Number.isFinite(n)) return lim.min
  return Math.min(lim.max, Math.max(lim.min, n))
}

// Minutos estimados da leitura de hoje (null sem leitura pra tocar).
export function readingEstimateMinutes(session) {
  if (!session || session.needsThemePick || session.type === 'reflection' || session.chStart == null) return null
  const words = Number(session.words)
  if (Number.isFinite(words) && words > 0) return Math.max(1, Math.round(words / NARRATION_WPM))
  const chapters = Number(session.chEnd ?? session.chStart) - Number(session.chStart) + 1
  return Math.max(1, (Number.isFinite(chapters) && chapters > 0 ? chapters : 1) * 4)
}

// O que a pessoa mudou à mão no mãos-livres, e só isso: { v: 2, enabled,
// minutes }. O formato antigo guardava a tela inteira a cada toque, e os
// minutos ficavam parados quando ela mudava o plano — dele valem as etapas,
// não os minutos.
export function handsFreePrefs(saved) {
  let raw = saved
  if (typeof raw === 'string') { try { raw = JSON.parse(raw) } catch { raw = null } }
  if (!raw || typeof raw !== 'object') raw = {}
  return { v: 2, enabled: { ...(raw.enabled ?? null) }, minutes: raw.v === 2 ? { ...(raw.minutes ?? null) } : {} }
}

// Por que uma etapa (Oração ou Reflexão) começa desligada hoje: 'done' — já
// foi feita; 'rest' — hoje não é dia dela no plano; null — é dia dela.
// `todaysSteps`: os passos de hoje; `ready`: os dias do plano já chegaram.
export function handsFreeOffToday(step, { todayRoutine = null, routineModules = null, todaysSteps = null, ready = true } = {}) {
  if (todayRoutine?.[step]) return 'done'
  return ready && (routineModules ?? []).includes(step) && !(todaysSteps ?? []).includes(step) ? 'rest' : null
}

// O tempo que tocou de verdade em cada etapa: pausado não conta, e um
// intervalo longo sem sinal (o aparelho dormiu) conta no máximo `maxGapSec`.
// `take` devolve os segundos até agora e zera — nada é somado duas vezes.
export function createPlayedClock(maxGapSec = 90) {
  let step = null
  let seconds = 0
  let last = null
  const tick = now => {
    if (step && last != null) { seconds += Math.min(maxGapSec, Math.max(0, (now - last) / 1000)); last = now }
  }
  return {
    start(nextStep, now, running = true) { step = nextStep; seconds = 0; last = running ? now : null },
    tick,
    pause(now) { tick(now); last = null },
    resume(now) { if (step) last = now },
    take(now, { keepGoing = false } = {}) {
      tick(now)
      const played = { step, seconds }
      seconds = 0
      if (!keepGoing) { step = null; last = null }
      return played
    },
    get step() { return step },
    get seconds() { return seconds },
  }
}

// As escolhas da tela, a partir do que ficou salvo (JSON ou objeto) e dos
// padrões do plano: { enabled: {prayer, reading, reflection}, minutes:
// {prayer, reflection} }. Salvo inválido ou parcial: completa com o padrão.
export function handsFreeChoices(saved, defaults) {
  const raw = handsFreePrefs(saved)
  const enabled = {}
  for (const s of HANDS_FREE_STEPS) {
    enabled[s] = typeof raw.enabled?.[s] === 'boolean' ? raw.enabled[s] : !!defaults.enabled?.[s]
  }
  const minutes = {}
  for (const s of ['prayer', 'reflection']) {
    minutes[s] = clampStepMinutes(s, raw.minutes?.[s] ?? defaults.minutes?.[s] ?? HANDS_FREE_LIMITS[s].min)
  }
  return { enabled, minutes }
}

// As etapas que vão tocar, na ordem: ligadas e disponíveis (sem leitura
// hoje, a Leitura não entra mesmo ligada).
export function handsFreeSteps(choices, readingMinutes) {
  return HANDS_FREE_STEPS.filter(s => choices.enabled[s] && (s !== 'reading' || readingMinutes != null))
}

// O tempo total das etapas que vão tocar, em minutos.
export function handsFreeTotal(choices, readingMinutes) {
  return handsFreeSteps(choices, readingMinutes)
    .reduce((sum, s) => sum + (s === 'reading' ? readingMinutes : choices.minutes[s]), 0)
}

// "33 min" / "1 h 05 min" — o total em destaque.
export function totalLabel(minutes) {
  const m = Math.max(0, Math.round(minutes))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest ? `${h} h ${String(rest).padStart(2, '0')} min` : `${h} h`
}

// Como o "Prefiro só ouvir" terminou: 'complete' só com tudo o que a pessoa
// escolheu concluído; 'noReading' quando a leitura não tocou; 'skipped'
// quando ela pulou alguma etapa. `done` e `failed`: listas de etapas.
export function handsFreeEnding(steps, done, failed) {
  if ((steps ?? []).every(s => done.includes(s))) return 'complete'
  return failed.some(s => !done.includes(s)) ? 'noReading' : 'skipped'
}
