// passosMath.js — a parte pura das telas de dentro do plano (handoff-
// passos-pedidos-53-54, S1–S5): a barra do dia, o cabeçalho do passo, o
// relógio, e a oração ACTS (trilha das etapas, rótulos, botões e as
// pastilhas de frase). As telas só mostram o que sai daqui.
import { stepName } from '../meuPlano/meuPlanoMath.js'
import { formatClock } from '../timer/formatClock.js'
import { tr, trN } from '../i18n/tr.js'

const tx = (lang, key, vars) => tr(lang, `passosTx.${key}`, vars)

// ── A barra do dia e o cabeçalho ────────────────────────────────────────

// Os passos de hoje com o passo que está na tela. Um passo feito fora do
// plano de hoje (dia de descanso, passo desligado) aparece sozinho — é o
// mesmo critério de "passo 1 de 1" que as telas já usavam.
export function stepPosition(todaysSteps, key) {
  const keys = (todaysSteps ?? []).includes(key) ? todaysSteps : [key]
  return { keys, n: keys.indexOf(key) + 1, total: keys.length }
}

// Um segmento por passo de hoje, com `minutes` (o flex) e o estado:
// 'done' (feito), 'now' (o passo que está na tela) ou 'upcoming'. É a
// mesma barra do Meu Plano; lá o "agora" é o primeiro não feito, aqui é o
// passo aberto.
export function dayBarSegments({ todaysSteps, minutes, dayEntry, current }) {
  const { keys } = stepPosition(todaysSteps, current)
  return keys.map(key => ({
    key,
    minutes: Math.max(1, minutes?.[key] ?? 1),
    status: key === current ? 'now' : dayEntry?.[key] ? 'done' : 'upcoming',
  }))
}

// "Passo 1 de 3, Oração" — o texto alternativo da barra.
export function dayBarAria(todaysSteps, key, lang = 'pt') {
  const { n, total } = stepPosition(todaysSteps, key)
  return tx(lang, 'stepAria', { n, total, name: stepName(key, lang) })
}

// "Passo 1 de 3 · ACTS" — a linha de baixo do cabeçalho do passo.
export function stepSubtitle(todaysSteps, key, mode, lang = 'pt') {
  const { n, total } = stepPosition(todaysSteps, key)
  return `${tr(lang, 'planoTx.stepOfTotal', { n, total })}${mode ? ` · ${mode}` : ''}`
}

// ── O relógio ───────────────────────────────────────────────────────────

// O que a pílula mostra: o tempo que falta, "MM:SS"; zerado, passa a
// contar para cima (overtime), como o relógio sempre fez.
export function clockDisplay(totalSeconds, elapsedSeconds) {
  const remaining = Math.round(totalSeconds - elapsedSeconds)
  return { text: formatClock(Math.abs(remaining)), overtime: remaining < 0 }
}

// O que o leitor de tela ouve — muda de minuto em minuto, não a cada
// segundo.
export function clockAria(totalSeconds, elapsedSeconds, running, lang = 'pt') {
  const remaining = Math.round(totalSeconds - elapsedSeconds)
  const minutes = Math.ceil(Math.abs(remaining) / 60)
  const amount = trN(lang, 'passosTx.minutes', minutes)
  const base = remaining > 0
    ? tx(lang, minutes === 1 ? 'remainOne' : 'remainMany', { amount })
    : remaining === 0 ? tx(lang, 'timeUp') : tx(lang, 'timeUpAgo', { amount })
  return tx(lang, running ? 'tapPause' : 'tapResume', { base })
}

// ── Oração ACTS (S1/S2) ─────────────────────────────────────────────────

// A trilha: cada etapa com o estado — 'done' (feita), 'now' (atual) ou
// 'upcoming'. `stages` é PRAYER_STAGES (prayer/prayerStages.js).
export function actsTrail(stages, currentIdx, lang = 'pt') {
  return stages.map((st, i) => ({
    id: st.id,
    name: st.title[lang] ?? st.title.pt,
    status: i < currentIdx ? 'done' : i === currentIdx ? 'now' : 'upcoming',
  }))
}

// "Etapa 2 de 4, Confissão" — o texto alternativo da trilha.
export function actsTrailAria(stages, currentIdx, lang = 'pt') {
  const st = stages[currentIdx]
  return tx(lang, 'stageAria', { n: currentIdx + 1, total: stages.length, name: st.title[lang] ?? st.title.pt })
}

// "2,5" · "3" · "3,8" — minutos de uma etapa, com uma casa quando precisa.
export function stageMinutes(seconds, lang = 'pt') {
  const rounded = Math.round((Math.max(0, seconds) / 60) * 10) / 10
  return lang === 'en' ? String(rounded) : String(rounded).replace('.', ',')
}

// "Etapa 2 de 4 · 2,5 min" — o rótulo do cartão preto (vira maiúscula por
// CSS).
export function stageCardLabel(currentIdx, total, stageSeconds, lang = 'pt') {
  // O tempo da oração já acabou (etapa com 0): só "Etapa 3 de 4" — o
  // relógio da etapa conta para cima, como o do cabeçalho.
  if (!(stageSeconds >= 30)) return tx(lang, 'stageCardNoTime', { n: currentIdx + 1, total })
  return tx(lang, 'stageCard', { n: currentIdx + 1, total, min: stageMinutes(stageSeconds, lang) })
}

// Quanto tempo cabe a uma etapa ACTS (pedido dela, 2026-12-29: os
// relógios têm que conversar). Ao entrar numa etapa, ela recebe uma parte
// igual do que SOBRA da oração: (total − o que já passou) ÷ etapas que
// faltam, contando a atual. Antes cada etapa nascia com total ÷ 4 e só
// "Pular" redistribuía — avançar pelo botão laranja ou demorar numa etapa
// deixava o relógio da etapa e o do cabeçalho contando coisas diferentes.
// Assim a soma das etapas que faltam é sempre o tempo que falta no
// cabeçalho, e a última etapa termina junto com a oração. Sem tempo
// sobrando: 0 (a etapa conta para cima).
export function stageShare(totalSeconds, elapsedAtStageStart, stagesLeft) {
  if (!(stagesLeft > 0) || !(totalSeconds > 0)) return 0
  return Math.max(0, totalSeconds - Math.max(0, elapsedAtStageStart)) / stagesLeft
}

// De onde o passo continua ao reabrir a tela no mesmo dia: o tempo já feito
// (`${step}Progress`, o mesmo que o cartão do Meu Plano desconta em "faltam
// 6 min") e, na oração por etapas, a etapa em que parou e quando ela
// começou. Passo já concluído, ou nunca começado: do zero. Tempo guardado
// sem etapa: a que caberia nele, em partes iguais.
export function resumeStep(dayEntry, step, { totalSeconds = 0, stages = 1 } = {}) {
  const progress = dayEntry?.[step] ? null : dayEntry?.[`${step}Progress`]
  const elapsed = Math.max(0, Number(progress?.elapsedSeconds) || 0)
  if (!elapsed) return { elapsed: 0, stage: 0, stageStart: 0 }
  if (Number.isInteger(progress.stage)) {
    return { elapsed, stage: Math.min(Math.max(0, progress.stage), stages - 1), stageStart: Math.min(elapsed, Math.max(0, Number(progress.stageStart) || 0)) }
  }
  const share = totalSeconds / stages
  const stage = share > 0 ? Math.min(stages - 1, Math.floor(elapsed / share)) : 0
  return { elapsed, stage, stageStart: stage * share }
}

// O nome do relógio da etapa quando ele é tocável: o que falta e o que o
// toque faz (pausar ou continuar a oração inteira).
export function stageClockToggleAria(stageSeconds, stageElapsed, running, lang = 'pt') {
  return tx(lang, running ? 'tapPause' : 'tapResume', { base: stageClockAria(stageSeconds, stageElapsed, lang) })
}

// O relógio da etapa, no cartão preto: o que falta da etapa atual
// ("01:42") e quanto dela já passou (a barra). Zerada, conta para cima,
// como o relógio do passo — informa, não cobra. A duração já vem com o
// que "Pular" redistribuiu.
export function stageClock(stageSeconds, stageElapsed) {
  const { text, overtime } = clockDisplay(stageSeconds, stageElapsed)
  const progress = stageSeconds > 0 ? Math.max(0, Math.min(1, stageElapsed / stageSeconds)) : 1
  return { text, overtime, progress }
}

// O que o leitor de tela ouve do relógio da etapa — de minuto em minuto.
export function stageClockAria(stageSeconds, stageElapsed, lang = 'pt') {
  const remaining = Math.round(stageSeconds - stageElapsed)
  if (remaining <= 0) return tx(lang, 'stageTimeUp')
  const minutes = Math.ceil(remaining / 60)
  return tx(lang, minutes === 1 ? 'stageLeftOne' : 'stageLeftMany', { amount: trN(lang, 'passosTx.minutes', minutes) })
}

// O rodapé: "Pular" à esquerda; o botão laranja nomeia a próxima etapa e,
// na última, termina a oração.
export function actsFooter(stages, currentIdx, lang = 'pt') {
  const next = stages[currentIdx + 1]
  return {
    skip: tx(lang, 'skip'),
    last: !next,
    primary: next ? (next.title[lang] ?? next.title.pt) : tx(lang, 'finishPrayer'),
  }
}

// A frase de uma pastilha, do jeito que entra no campo: sem as reticências.
export function starterText(phrase) {
  return String(phrase ?? '').replace(/\s*(…|\.{3})\s*$/, '').trimEnd()
}

// Tocar numa pastilha escreve a frase no campo: campo vazio recebe a
// frase; campo com texto ganha a frase numa linha nova; a mesma frase de
// novo, logo depois de posta, não repete. Termina com um espaço — o
// cursor fica no fim, pronto pra continuar a frase.
export function insertStarter(text, phrase) {
  const start = starterText(phrase)
  if (!start) return text ?? ''
  const current = (text ?? '').replace(/\s+$/, '')
  if (!current) return `${start} `
  const lastLine = current.slice(current.lastIndexOf('\n') + 1).trim()
  if (lastLine === start) return `${current} `
  return `${current}\n${start} `
}
