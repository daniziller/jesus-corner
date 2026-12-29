// Testa o que mantém o modo mãos-livres andando sozinho
// (src/audio/playbackWatch.js): nada espera um toque depois de "Iniciar"
// (pedido dela, 2026-12-29).
import { readFileSync } from 'node:fs'
import { withTimeout, playbackVerdict, watchPlayback, STALL_SECONDS } from '../src/audio/playbackWatch.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`   esperado ${JSON.stringify(expected)}\n   veio     ${JSON.stringify(actual)}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── O que fazer com o áudio ──
const v = o => playbackVerdict({ paused: false, ended: false, held: false, still: 0, ...o })
check('tocando, ou pausado pela pessoa: nada a fazer', [v({}), v({ held: true, paused: true, still: 600 }), v({ ended: true, still: 600 })], ['ok', 'ok', 'ok'])
check('pausado por fora (ligação): retoma', [v({ paused: true, still: 1 }), v({ paused: true, still: 3 })], ['ok', 'resume'])
check('carregando devagar: espera; travado: desiste', [v({ still: STALL_SECONDS - 1 }), v({ still: STALL_SECONDS })], ['ok', 'stalled'])

// ── Um pedido que nunca responde ──
check('responde a tempo', await withTimeout(Promise.resolve('ok'), 50), 'ok')
check('erro do pedido passa adiante', await withTimeout(Promise.reject(new Error('404')), 50).catch(e => e.message), '404')
check('sem resposta: desiste', await withTimeout(new Promise(() => {}), 20).catch(e => e.message), 'timeout')

// ── A conferência, com o relógio na mão ──
const realSet = globalThis.setInterval, realClear = globalThis.clearInterval
let tick = null
globalThis.setInterval = fn => { tick = fn; return 1 }
globalThis.clearInterval = () => { tick = null }
const roda = n => { for (let i = 0; i < n; i++) tick?.() }
const audio = { currentTime: 5, paused: false, ended: false, plays: 0, play() { this.plays++; return Promise.resolve() } }
let held = false, mine = true, stalled = 0
const liga = () => watchPlayback(audio, { isMine: () => mine, isHeld: () => held, onStalled: () => { stalled++ } })
liga(); held = true; roda(100)
check('pausa longa da pessoa não derruba o áudio', [stalled, audio.plays], [0, 0])
held = false; roda(STALL_SECONDS - 1)
check('depois de continuar, a contagem começa do zero', stalled, 0)
roda(1)
check('travado: avisa uma vez e para de conferir', [stalled, tick], [1, null])
liga(); audio.paused = true; roda(4)
check('pausado por fora: tocou de novo', audio.plays > 0, true)
mine = false; roda(1)
check('outro áudio no elemento: para de conferir', [tick, stalled], [null, 1])
globalThis.setInterval = realSet; globalThis.clearInterval = realClear

// ── Ligado na tela ──
const tela = ler('src/screens/HandsFreeScreen.jsx')
check('etapas e textos ficam os do começo', [/startedRef\.current = \{ steps, queue: readingQueue, day: dateKey\(\) \}/.test(tela), /startedRef\.current\?\.steps \?\? liveSteps/.test(tela), /startedRef\.current\?\.queue \?\? liveQueue/.test(tela)], [true, true, true])
check('cada capítulo ouvido até o fim fica marcado (gravação e voz)', (tela.match(/onChapterRead\?\.\(rs, /g) ?? []).length, 2)
check('App marca o capítulo sem encerrar o dia', /onChapterRead=\{markChapterFromHandsFree\}/.test(ler('src/App.jsx')), true)
check('gravação e voz conferem se o som anda', ['recordedBible', 'premiumSpeech'].map(f => /watchPlayback\(el, /.test(ler(`src/audio/${f}.js`))), [true, true])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do mãos-livres contínuo passaram.')
