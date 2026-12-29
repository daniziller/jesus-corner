// Correções de 29/12: o que a pessoa escreve, a Bíblia em áudio, a trava de
// tela, os relógios de Oração e Reflexão, a pílula, o "Prefiro só ouvir" e a
// busca sem internet.
// Rodar: node scripts/test-varredura-29-biblia.mjs
import { readFileSync } from 'node:fs'
import { juntarTexto, applyChange, applyChanges, nextChange, putChange, removeSent, markTried } from '../src/notes/notasPendentesMath.js'
import { handsFreeEnding } from '../src/audio/onTheGoMath.js'
import { resumeStep, stageShare } from '../src/passos/passosMath.js'
import { floatingTimerFor } from '../src/timer/floatingTimerMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failed++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) console.log(`    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`)
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const NOW = '2026-12-29T12:00:00.000Z'
const app = src('src/App.jsx')
const leitor = src('src/screens/ReadingBlockView.jsx')
const oracao = src('src/screens/PrayerScreen.jsx')
const reflexao = src('src/screens/ReflectionScreen.jsx')

// ── Nada do que se escreve se perde ──
check('continuar o texto que está na conta troca, sem repetir', juntarTexto('Oi', ['Oi'], 'Oi, Deus'), 'Oi, Deus')
check('texto de outro aparelho fica, e o novo entra depois', juntarTexto('De manhã', ['Oi'], 'De tarde'), 'De manhã\n\nDe tarde')
const texto = (text, known = [], visit = 'v1') => ({ visit, at: NOW, kind: 'text', known, text })
check('a mudança guardada entra na nota', applyChange({ text: 'Oi' }, texto('Oi, Deus', ['Oi']), NOW).text, 'Oi, Deus')
check('várias guardadas entram na ordem', applyChanges(null, [texto('Um'), texto('Dois', [], 'v2')], NOW).text, 'Um\n\nDois')
const tentada = markTried(texto('Oi, Deus', ['Oi']))
check('resposta perdida: escrever mais não repete o que já chegou', applyChange({ text: 'Oi, Deus' }, nextChange(tentada, texto('Oi, Deus. Amém', ['Oi'])), NOW).text, 'Oi, Deus. Amém')
const lista = putChange(putChange([], texto('a')), texto('ab'))
check('a mesma visita guarda só a última escrita', lista.map(c => c.text), ['ab'])
check('o que foi enviado sai da lista; o que veio depois fica', removeSent([texto('ab'), texto('c', [], 'v2')], [texto('ab')]).map(c => c.text), ['c'])
check('as telas gravam pela cópia do aparelho', ['src/screens/ReflectionScreen.jsx', 'src/components/biblia/RecapDoLivro.jsx', 'src/screens/ReadingBlockView.jsx'].map(p => /useGravaNota\(/.test(src(p))), [true, true, true])
check('grava ao esconder o app e ao voltar a internet', ['visibilitychange', 'pagehide', 'online'].map(e => src('src/notes/useGravaNota.js').includes(`'${e}'`)), [true, true, true])
check('sair avisa quando há texto que não chegou à conta', [/hasPendingNotes\(/.test(app), /onLogout=\{requestLogout\}/.test(app)], [true, true])
check('os avisos existem nos dois idiomas', ['pt', 'en'].flatMap(l => ['saving', 'saved', 'kept', 'error', 'logoutTitle', 'logoutText', 'logoutConfirm'].filter(k => !STRINGS[l].salvarTx?.[k])), [])

// Um set… de estado que já não existia parava a limpeza no meio: rotina, abas e
// buscas recentes de quem saiu ficavam para a conta seguinte.
const limpeza = app.slice(app.indexOf('function resetSessionState()'), app.indexOf('function refreshSocialState()'))
check('sair limpa tudo: cada set… da limpeza existe', [...new Set(limpeza.match(/\bset[A-Z]\w*(?=\()/g))].filter(n => !new RegExp(`(, ${n}\\] =|function ${n}\\(|const ${n} =)`).test(app)), [])

// ── Bíblia em áudio e trava de tela ──
const audio = src('src/audio/BibleListenProvider.jsx')
check('o pedido do áudio tem limite de tempo', /withTimeout\(recordedChapterLink\([\s\S]{0,60}?LINK_TIMEOUT_MS\)/.test(audio), true)
check('a leitura pede a trava de novo ao voltar a ficar visível', /keepScreenOn[\s\S]{0,900}?visibilitychange/.test(leitor), true)

// ── Continuar de onde parou ──
const T = { totalSeconds: 600, stages: 4 }
check('dia novo ou passo nunca começado: do zero', [resumeStep(undefined, 'prayer', T), resumeStep({ prayerProgress: { startedAt: NOW } }, 'prayer', T)], [{ elapsed: 0, stage: 0, stageStart: 0 }, { elapsed: 0, stage: 0, stageStart: 0 }])
check('passo já feito: refazer começa do zero', resumeStep({ prayer: true, prayerProgress: { elapsedSeconds: 240 } }, 'prayer', T).elapsed, 0)
const volta = resumeStep({ prayerProgress: { elapsedSeconds: 240, stage: 2, stageStart: 200 } }, 'prayer', T)
check('volta na etapa em que parou', volta, { elapsed: 240, stage: 2, stageStart: 200 })
check('o que falta das etapas é o que falta no cabeçalho', stageShare(600, volta.stageStart, 4 - volta.stage) * 2 - (volta.elapsed - volta.stageStart), 600 - 240)
check('tempo guardado antes, sem etapa: a que caberia nele', resumeStep({ prayerProgress: { elapsedSeconds: 320 } }, 'prayer', T), { elapsed: 320, stage: 2, stageStart: 300 })
check('além do tempo: fica na última etapa', resumeStep({ prayerProgress: { elapsedSeconds: 900 } }, 'prayer', T).stage, 3)
check('a reflexão continua do tempo dela', resumeStep({ reflectionProgress: { elapsedSeconds: 90 } }, 'reflection').elapsed, 90)
check('as duas telas nascem com o tempo já feito', [oracao, reflexao].map(s => /initialSeconds: resumed\.elapsed/.test(s)), [true, true])
check('concluir apaga o tempo guardado, na tela e na conta', [app, src('src/routine/dailyRoutineStore.js')].map(s => /if \(done && step !== 'reading'\) delete today\[`\$\{step\}Progress`\]/.test(s)), [true, true])
check('uma sessão que virou a noite não vira tempo do dia seguinte', /dayRef\.current !== dateKey\(\)\) return/.test(app), true)
check('a pregação guarda e devolve trecho, posição e relógio da leitura do plano', [/reading: freeReading \? null : \{ opened, scrollTop:/.test(leitor), /passageNav\?\.readingReturn\?\.\(\)/.test(leitor), /useState\(back\?\.clock\.seconds \?\? 0\)/.test(leitor), /useRef\(!!back\)/.test(leitor), /if \(activeTab !== 'sermonNote'\) readingReturnRef\.current = null/.test(app)], [true, true, true, true, true])

// ── A pílula ──
const parado = { running: false, elapsed: 0, done: false, dismissed: false }
const pausada = { ...parado, elapsed: 90 }
const pill = (over = {}) => floatingTimerFor({ inPlan: false, activeTab: 'home', prayer: parado, reflection: parado, ...over })
check('pausada com tempo feito: continua à vista', pill({ prayer: pausada }), { tab: 'prayer', running: false })
check('sem tempo, concluída ou dispensada: some', [pill(), pill({ prayer: { ...pausada, done: true } }), pill({ prayer: { ...pausada, dismissed: true } })], [null, null, null])
check('andando ganha da pausada', pill({ prayer: pausada, reflection: { ...pausada, running: true } }), { tab: 'reflection', running: true })
check('na própria tela, em outro passo e no plano não aparece', [pill({ activeTab: 'prayer', prayer: pausada }), pill({ activeTab: 'reflection', prayer: pausada }), pill({ inPlan: true, prayer: pausada })], [null, null, null])
check('andando, aparece por cima do outro passo como antes', pill({ activeTab: 'reflection', prayer: { ...pausada, running: true } }), { tab: 'prayer', running: true })
check('dispensar tem nome nos dois idiomas', [!!STRINGS.pt.timer.dismissFloating, !!STRINGS.en.timer.dismissFloating], [true, true])
check('voltar da lista ou dos comentários retoma só o que a ida pausou', [/pausedToLeaveRef\.current = running/.test(oracao), (oracao.match(/pauseToLeave\(\);/g) ?? []).length], [true, 2])

// ── Prefiro só ouvir ──
const passos = ['prayer', 'reading']
check('fim: completa só quando concluiu o que escolheu', [
  handsFreeEnding(passos, ['prayer', 'reading'], []),
  handsFreeEnding(passos, ['prayer'], []),
  handsFreeEnding(passos, ['prayer'], ['reading']),
], ['complete', 'skipped', 'noReading'])

// ── Busca sem internet ──
const busca = src('src/screens/BuscaScreen.jsx')
check('a busca avisa que não carregou e deixa tentar de novo', [/buscaTx\.versesFailedTitle|'versesFailedTitle'/.test(busca), /'online'/.test(busca)], [true, true])
check('com texto nos dois idiomas', ['pt', 'en'].flatMap(l => ['versesFailedTitle', 'versesFailedText', 'retry'].filter(k => !STRINGS[l].buscaTx[k])), [])

if (failed) { console.error(`\n${failed} falha(s).`); process.exit(1) }
console.log('\nTudo certo.')
