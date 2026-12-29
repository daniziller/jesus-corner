// Mãos-livres: a leitura é EXATAMENTE a da leitura do dia (pedido dela,
// 2026-12-24) — os mesmos capítulos (só os que faltam do trecho de hoje) e
// os mesmos minutos do Meu Plano, não o trecho inteiro nem o tempo pela
// velocidade da narração.
import { readFileSync } from 'node:fs'
import { todayPassage, unreadPassageRange, unreadPassageMinutes, unreadPassageTitle } from '../src/plan/readingTimes.js'
import { buildBookSessions } from '../src/data/dynamicSessions.js'
import { WORDS_PER_MINUTE } from '../src/data/bibleBlocks.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) falhas++
  console.log(`${ok ? 'OK' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}

const s = buildBookSessions('Êxodo', 36 * WORDS_PER_MINUTE, 1).sessions.find(x => x.chStart === 35)
check('trecho de exemplo: Êxodo 35–38', [s.chStart, s.chEnd], [35, 38])

const nada = new Set()
check('nada lido: o trecho inteiro, com os minutos da leitura do dia',
  todayPassage(s, nada), { chStart: 35, chEnd: 38, minutes: unreadPassageMinutes(s, nada) })

const lidos = new Set(['Êxodo:35', 'Êxodo:36'])
const p = todayPassage(s, lidos)
check('com 35 e 36 lidos: só 37–38', [p.chStart, p.chEnd], [37, 38])
check('minutos iguais aos do Meu Plano', p.minutes, unreadPassageMinutes(s, lidos))
check('mesmo par do título da leitura do dia', unreadPassageTitle(s, lidos), `Êxodo ${p.chStart}–${p.chEnd}`)
check('reflexão de fim de livro: sem trecho', todayPassage({ type: 'reflection', book: 'Êxodo' }, nada), null)
check('escolher o tema: sem trecho', todayPassage({ needsThemePick: true }, nada), null)
check('tudo lido: o trecho inteiro', unreadPassageRange(s, new Set(['Êxodo:35', 'Êxodo:36', 'Êxodo:37', 'Êxodo:38'])), { chStart: 35, chEnd: 38 })

const tela = readFileSync(new URL('../src/screens/HandsFreeScreen.jsx', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
check('App monta session.todayPassage', /session\.todayPassage = session\.planFinished \? null : todayPassage\(session\.todaySession, planCompletedSet\)/.test(app), true)
check('mãos-livres usa os minutos do trecho de hoje', /todayPassage \? todayPassage\.minutes/.test(tela), true)
check('mãos-livres lê o trecho de hoje (não o todaySession inteiro)', /readingSession \? \[readingSession\]/.test(tela) && !/todaySession\.chStart/.test(tela), true)
// Varredura 26/12: leitura já feita ou dia sem leitura fica de fora; no
// plano por tema com vários textos hoje, lê todos, na ordem.
check('App avisa se a leitura de hoje já foi feita e se hoje é dia de leitura', [/session\.readingDoneToday = !!entry\?\.reading/.test(app), /session\.readingDayToday = /.test(app)], [true, true])
check('mãos-livres tira a leitura quando já foi feita, o plano terminou ou não é dia', /readingOff = session\.readingDoneToday \? 'done' : session\.planFinished \? 'end' : session\.readingDayToday === false \? 'rest' : null/.test(tela) && /if \(readingOff\) return null/.test(tela), true)
check('plano por tema com vários textos: App monta a fila e o mãos-livres lê um depois do outro', [/session\.todayPassages = list\.length \? list\.map\(\(p, i\) => \(\{ \.\.\.p, minutes: i \? 0 : session\.todayReadingMinutes \}\)\) : null/.test(app), /runReadingStep\(qIdx \+ 1\)/.test(tela), /onFinishReading\?\.\(rs, \{ openedOn: /.test(tela)], [true, true, true])
check('cada texto ouvido é o que se marca como lido', /const ts = passage \?\? sessionRef\.current\?\.todaySession/.test(app), true)

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
