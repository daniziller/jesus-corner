// Testa a parte pura do Hoje (redesenho de 2027-01-01): src/hoje/hojeMath.js e
// o que o Hoje pede às funções da gamificação (recentSeals, footerBook).
// Roda com: node scripts/test-hoje.mjs (ou `npm test`).
import { readFileSync } from 'node:fs'
import { GAMIFICATION_BOOKS } from '../src/data/gamificationBlocks.js'
import { computeBibleProgress, footerBook } from '../src/gamification/bibleProgressMath.js'
import { recentSeals } from '../src/gamification/sealDetails.js'
import { computeMeuPlano, stepShortDetail } from '../src/meuPlano/meuPlanoMath.js'
import {
  weekStrip, bibleSummary, bibleFinishedIso, bibleCardAria, timeLabel, walkNumbers, trailSummary,
  buildPlanCard, planButton, planCardKind, nextMarkedDay, nextDayLabel, homePhrase, homeVerse, requestsSummary, paraVoceRows, notesCard,
} from '../src/hoje/hojeMath.js'
import { messagesBadgeText, communityTabLabel, totalUnreadMessages } from '../src/groups/messagesBadge.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : `\n    esperado: ${JSON.stringify(expected)}\n    recebido: ${JSON.stringify(actual)}`}`)
}
const src = caminho => readFileSync(new URL(`../src/${caminho}`, import.meta.url), 'utf8')

function setOf(spec) {
  const set = new Set()
  for (const [nome, n] of Object.entries(spec)) for (let c = 1; c <= n; c++) set.add(`${nome}:${c}`) // chave de completed_keys
  return set
}
const ALL = ['prayer', 'reading', 'study', 'reflection']
const TRES = ['prayer', 'reading', 'reflection']
const todos = Array(7).fill(true)
const nenhum = Array(7).fill(false)
const stepDays = { prayer: todos, reading: todos, study: nenhum, reflection: todos }
// Terça, 1 de setembro de 2026 (a semana vai de 31/8 a 6/9).
const HOJE = new Date(2026, 8, 1, 21, 30)
const TUE = 1

// ── A semana ────────────────────────────────────────────────────────────
const semana = (dailyRoutine, opts = {}) => weekStrip({ stepDays, routineModules: TRES, weeklyDays: todos, dailyRoutine, today: HOJE, ...opts })
const tipos = (...a) => semana(...a).map(d => d.kind)
check('segunda a domingo, com "Hoje" no lugar da letra', semana({}).map(d => [d.letter, d.num]), [['S', 31], ['Hoje', 1], ['Q', 2], ['Q', 3], ['S', 4], ['S', 5], ['D', 6]])
check('hoje por fazer e os dias com plano', tipos({}), ['scheduled', 'today', 'scheduled', 'scheduled', 'scheduled', 'scheduled', 'scheduled'])
check('dia feito e hoje feito', tipos({ '2026-08-31': { reading: true }, '2026-09-01': { reading: true } }).slice(0, 2), ['done', 'todayDone'])
check('dia que passou sem leitura continua só "com plano"', semana({})[0].kind, 'scheduled')
const segQuaSex = [true, false, true, false, true, false, false]
const soTres = { stepDays: { prayer: segQuaSex, reading: segQuaSex, study: nenhum, reflection: segQuaSex } }
check('sem nada marcado: só o número; hoje de descanso mantém o contorno', tipos({}, soTres), ['scheduled', 'todayRest', 'scheduled', 'none', 'scheduled', 'none', 'none'])
check('leu num dia de descanso: conta como feito', tipos({ '2026-09-01': { reading: true } }, soTres)[1], 'todayDone')
check('num dia com leitura, só orar não fecha o dia', tipos({ '2026-09-01': { prayer: true } })[1], 'today')
const soOracao = { stepDays: { prayer: todos, reading: segQuaSex, study: nenhum, reflection: nenhum } }
check('num dia só de oração, orar fecha o dia', tipos({ '2026-09-01': { prayer: true } }, soOracao)[1], 'todayDone')
check('passo desligado na rotina não marca o dia', tipos({}, { routineModules: ['reflection'], ...soOracao })[2], 'none')
check('dias do plano ainda não chegaram: usa os da meta', tipos({}, { stepDays: null, weeklyDays: segQuaSex }), ['scheduled', 'todayRest', 'scheduled', 'none', 'scheduled', 'none', 'none'])
check('leitor de tela diz o dia e o estado', semana({ '2026-08-31': { reading: true } }, soTres).slice(0, 4).map(d => d.aria), ['segunda: feito', 'terça (Hoje): sem plano', 'quarta: com plano', 'quinta: sem plano'])
check('a hora não muda nada', [0, 6, 12, 23].map(h => tipos({}, { today: new Date(2026, 8, 1, h) }).join()).every((x, _, a) => x === a[0]), true)

// ── A caminhada ─────────────────────────────────────────────────────────
const exemplo = computeBibleProgress(setOf({ 'Gênesis': 41, Salmos: 5, Jonas: 4 }))
check('ao lado da roda', bibleSummary(exemplo, 'Gênesis', null), { title: '50 capítulos lidos', lines: ['Gênesis 41 de 50', 'faltam 9 para o selo'] })
check('rótulo da roda', bibleCardAria(exemplo), 'Sua Bíblia, 4,2% lida, 50 de 1.189 capítulos')
check('singular: "falta 1 para o selo"', bibleSummary(computeBibleProgress(setOf({ 'Gênesis': 49 })), 'Gênesis', null).lines[1], 'falta 1 para o selo')
check('conta nova', bibleSummary(computeBibleProgress(new Set()), 'Gênesis', null), { title: 'Sua leitura começa aqui', lines: ['Comece por onde quiser'] })
const semAtual = computeBibleProgress(setOf({ Jonas: 4, Salmos: 5, Rute: 3 }))
check('livro atual completo cai no selo mais perto', [footerBook(semAtual, 'Jonas'), bibleSummary(semAtual, 'Jonas', null).lines], ['Rute', ['Rute 3 de 4', 'falta 1 para o selo']])
const inteira = computeBibleProgress(setOf(Object.fromEntries(GAMIFICATION_BOOKS.map(b => [b.nome, b.capitulos]))))
check('Bíblia inteira: quando terminou; sem a data ainda, nada inventado', [bibleSummary(inteira, null, '2026-09-14T12:00:00Z'), bibleSummary(inteira, null, null).lines], [{ title: '1.189 capítulos lidos', lines: ['Terminada em setembro de 2026'] }, []])
check('data de término = capítulo lido mais recente', bibleFinishedIso([{ created_at: '2026-01-02T10:00:00Z' }, { created_at: '2026-09-14T12:00:00Z' }, { created_at: null }, null]), '2026-09-14T12:00:00Z')
check('sem linhas: sem data', bibleFinishedIso([]), null)
check('tempo com Deus: minutos, horas e horas de sobra', [timeLabel(0), timeLabel(36 * 60), timeLabel(4 * 3600 + 5 * 60), timeLabel(120 * 3600 + 1800)], ['0 min', '36 min', '4h05', '120 h'])
check('os três números', walkNumbers({ weeks: 18, seconds: 31500, books: 1 }).map(n => [n.value, n.label]), [['18', 'semanas na meta'], ['8h45', 'com Deus'], ['1', 'livro completo']])
check('carregando: sem número, nunca zero', walkNumbers({ weeks: null, seconds: null, books: 0 }).map(n => n.value), [null, null, '0'])
check('trilha: onde está e quanto falta', trailSummary({ level: 3, toNext: 1020 }).line.startsWith('faltam 1.020 pontos para '), true)
check('trilha: um ponto', trailSummary({ level: 3, toNext: 1 }).line.startsWith('falta 1 ponto para '), true)

// ── Selos mais recentes ─────────────────────────────────────────────────
const seals = {
  Jonas: { completedAt: '2026-03-01T10:00:00Z' },
  Rute: { completedAt: '2026-06-01T10:00:00Z' },
  Obadias: { completedAt: '2026-01-01T10:00:00Z' },
  Judas: { completedAt: '2026-08-01T10:00:00Z' },
}
check('três mais recentes, o mais novo primeiro', recentSeals(['Rute', 'Obadias', 'Jonas', 'Judas'], seals), ['Judas', 'Rute', 'Jonas'])
check('um selo só', recentSeals(['Jonas'], seals), ['Jonas'])
check('nenhum selo', recentSeals([], seals), [])
check('livro completo ainda sem linha gravada entra como o mais novo', recentSeals(['Jonas', 'Filemom'], seals), ['Filemom', 'Jonas'])
check('linha gravada de livro que deixou de estar completo não aparece', recentSeals(['Jonas'], seals), ['Jonas'])
check('empate de data: ordem de entrada', recentSeals(['Rute', 'Jonas'], { Rute: { completedAt: 'x' }, Jonas: { completedAt: 'x' } }), ['Rute', 'Jonas'])

// ── Cartão do dia ───────────────────────────────────────────────────────
const minutes = { prayer: 10, reading: 15, study: 10, reflection: 8 }
const ctx = { prayerMethod: 'acts', reflectionMethod: 'questions', readingPassage: 'Gênesis 42', readingDonePassage: 'Gênesis 42', study: null, nextPassage: 'Gênesis 43', nextMinutes: 15 }
function card(dayEntry, { free = false, lang = 'pt', ...opts } = {}) {
  const sd = opts.stepDays ?? stepDays
  const mods = opts.routineModules ?? (free ? ['reading'] : TRES)
  const state = computeMeuPlano({ routineModules: mods, stepDays: sd, minutes: opts.minutes ?? minutes, dayEntry, todayIdx: TUE })
  return buildPlanCard({ loadError: false, stepDays: sd, routineModules: mods, nextModules: opts.nextModules, state, ctx: { ...ctx, readToday: !!dayEntry.reading, spentMinutes: 32, ...opts.ctx }, today: HOJE, lang, free })
}
const nada = card({})
check('nada feito: preto, com o trecho e o tempo', [nada.kind, nada.tone, nada.label, nada.title, nada.right, nada.line], ['before', 'ink', 'Seu plano de hoje', 'Gênesis 42', '33 min', null])
check('nada feito: "Começar" laranja → Meu Plano, e os dois botões menores', nada.button, {
  label: 'Começar', primary: true, arrow: true, action: 'plan',
  extras: [{ label: 'Ajustar plano', icon: 'SlidersHorizontal', action: 'adjust' }, { label: 'Mãos-livres', icon: 'AudioLines', action: 'listen' }],
})
check('nada feito: os passos abertos', nada.steps.map(s => [s.name, s.detail, s.done, s.right]), [['Oração', 'guiada', false, '10 min'], ['Leitura', 'Gênesis 42', false, '15 min'], ['Reflexão', 'com perguntas', false, '8 min']])
const meio = card({ prayer: true })
check('no meio: o que falta e "Continuar"', [meio.kind, meio.right, meio.button.label, meio.button.action, meio.button.extras.length], ['during', 'faltam 23 min', 'Continuar', 'plan', 2])
check('no meio: oração "feita", as outras a fazer', meio.steps.map(s => [s.done, s.right]), [[true, 'feita'], [false, '15 min'], [false, '8 min']])
check('cada passo anuncia nome, minutos e feito/a fazer', meio.steps.map(s => s.aria), ['Oração, 10 minutos, feita', 'Leitura, 15 minutos, a fazer', 'Reflexão, 8 minutos, a fazer'])
const aberto = card({ prayerProgress: { startedAt: new Date(2026, 8, 1, 6, 40).toISOString(), elapsedSeconds: 120 } })
check('interrompido no primeiro passo: "Continuar"', [aberto.kind, aberto.button.label], ['during', 'Continuar'])
check('singular: "falta 1 min" e "1 minuto"', (c => [c.right, c.steps[2].aria])(card({ prayer: true, reading: true }, { minutes: { ...minutes, reflection: 1 } })), ['falta 1 min', 'Reflexão, 1 minuto, a fazer'])

const feito = card({ prayer: true, reading: true, reflection: true })
check('feito: branco, com o tempo de verdade', [feito.kind, feito.tone, feito.label, feito.title, feito.steps], ['done', 'done', 'Plano de hoje concluído', '32 minutos com Deus', []])
check('feito: a próxima leitura e "Ler mais"', [feito.next, feito.button], [{ title: 'Próxima leitura: Gênesis 43', passage: 'Gênesis 43', sub: 'amanhã, 15 min' }, { label: 'Ler mais', primary: false, arrow: false, action: 'read' }])
const completo = { prayer: true, reading: true, reflection: true }
check('feito: um minuto; sem tempo guardado, o que foi lido; carregando, nada', [1, null, undefined].map(spentMinutes => card(completo, { ctx: { spentMinutes } }).title), ['1 minuto com Deus', 'Gênesis 42', null])
check('feito, com o plano terminado: sem próxima leitura', [card(completo, { ctx: { nextPassage: '' } }).next, card(completo, { nextModules: ['prayer', 'reflection'] }).next], [null, null])
check('feito: a próxima leitura é no próximo dia marcado', card(completo, { stepDays: { ...stepDays, reading: [false, true, false, false, false, false, true] } }).next.sub, 'domingo, 15 min')
const diaDeOracao = { stepDays: { ...stepDays, reading: segQuaSex } }
check('dia sem leitura, feito: convida a ler; se também leu, "Ler mais"', [card({ prayer: true, reflection: true }, diaDeOracao).button.label, card(completo, diaDeOracao).button.label], ['Ler a Bíblia', 'Ler mais'])

const semHoje = todos.map((_, i) => i !== TUE)
const folga = dias => ({ stepDays: { prayer: dias, reading: dias, study: nenhum, reflection: dias } })
const descanso = card({}, folga(semHoje))
check('descanso: areia, quando volta e com o quê', [descanso.kind, descanso.tone, descanso.title, descanso.line, descanso.steps, descanso.right], ['rest', 'rest', 'Hoje é descanso', 'Você volta amanhã, com Gênesis 43.', [], null])
check('descanso: "Ler mesmo assim", sem botões menores', descanso.button, { label: 'Ler mesmo assim', primary: false, arrow: false, action: 'read' })
check('descanso: o próximo dia marcado, não só amanhã', [card({}, folga([false, false, false, false, false, true, false])).line, card({}, folga([true, false, false, false, false, false, false])).line], ['Você volta no sábado, com Gênesis 43.', 'Você volta na segunda, com Gênesis 43.'])
check('descanso: se o próximo dia não tem leitura, não promete o trecho', card({}, { stepDays: { ...folga(semHoje).stepDays, reading: [false, false, false, true, false, false, false] } }).line, 'Você volta amanhã.')
const leuNoDescanso = card({ reading: true }, folga(semHoje))
check('leu no dia de descanso: cartão de feito', [leuNoDescanso.kind, leuNoDescanso.label, leuNoDescanso.title, leuNoDescanso.button.label], ['done', 'Você leu no seu dia de descanso', '32 minutos com Deus', 'Ler mais'])
const soLeituraDescansa = card({}, diaDeOracao)
check('só a leitura descansa: o plano continua e diz quando ela volta', [soLeituraDescansa.kind, soLeituraDescansa.title, soLeituraDescansa.line], ['before', 'Oração', 'Hoje é descanso da leitura. Ela volta amanhã.'])

const semPlano = card({}, folga(nenhum))
check('sem plano: "Monte seu plano" → Ajustar', [semPlano.kind, semPlano.title, semPlano.button.label, semPlano.button.primary, semPlano.button.action, semPlano.steps], ['noPlan', 'Monte seu plano', 'Criar meu plano', true, 'adjust', []])
check('sem plano: dia marcado só em passo desligado também é sem plano', card({}, { routineModules: ['prayer'], stepDays: { prayer: nenhum, reading: todos, study: nenhum, reflection: nenhum } }).kind, 'noPlan')
const estudo = { ctx: { study: { title: 'Ansiedade', dayN: 2, dayTotal: 7 } }, routineModules: ALL }
const diaDeEstudo = { ...estudo, stepDays: { prayer: todos, reading: nenhum, study: todos, reflection: todos } }
check('dia de estudo: o nome do estudo e o dia; "feito" no masculino; sem "descanso da leitura"', (c => [c.title, c.steps[1].detail, card({ prayer: true, study: true }, diaDeEstudo).steps[1].right, c.line])(card({}, diaDeEstudo)), ['Ansiedade', 'Ansiedade, dia 2', 'feito', null])
check('leitura e estudo no mesmo dia: o título é a leitura', (c => [c.title, c.steps.map(s => s.key), c.right])(card({}, { ...estudo, stepDays: { prayer: todos, reading: todos, study: todos, reflection: todos } })), ['Gênesis 42', ALL, '43 min'])
check('modos livres e leitura sem trecho', (c => [c.steps.map(s => s.detail), c.title])(card({}, { ctx: { prayerMethod: 'free', reflectionMethod: 'free', readingPassage: '' } })), [['livre', '', 'livre'], 'Leitura'])
check('leitura feita no meio do plano: mostra o que foi lido', (c => [c.title, c.steps[1].detail])(card({ prayer: true, reading: true }, { ctx: { readingPassage: 'Gênesis 43' } })), ['Gênesis 42', 'Gênesis 42'])
check('detalhe curto direto', ALL.map(k => stepShortDetail(k, ctx)), ['ACTS', 'Gênesis 42', '', 'com perguntas'])
const falha = { loadError: true, stepDays: null, routineModules: TRES, state: null, ctx }
check('carregando: nada a mostrar ainda', buildPlanCard({ ...falha, loadError: false }), { kind: 'loading' })
check('erro: tentar de novo', (c => [c.kind, c.title, c.button.label, c.button.action, c.steps])(buildPlanCard(falha)), ['error', 'Não foi possível carregar seu plano', 'Tentar novamente', 'retry', []])
check('erro tem precedência sobre o resto', planCardKind({ loadError: true, stepDays, routineModules: TRES, state: {} }), 'error')

check('o próximo dia pula a pausa', nextMarkedDay(todos, { pauses: [{ startKey: '2026-09-02', endKey: '2026-09-09' }], today: HOJE }).inDays, 9)
check('sem dia marcado: não há próximo', [nextMarkedDay(nenhum, { today: HOJE }), nextMarkedDay(null)], [null, null])
const em = (n, frase) => nextDayLabel({ date: new Date(2026, 8, 1 + n), inDays: n }, 'pt', frase)
check('como se diz o dia', [em(1), em(3), em(5), em(7), em(12)], ['amanhã', 'sexta', 'domingo', 'próxima terça', '13 de setembro'])
check('dentro da frase', [em(1, true), em(3, true), em(5, true), em(7, true), em(12, true)], ['amanhã', 'na sexta', 'no domingo', 'na próxima terça', 'em 13 de setembro'])

// ── O cartão no grátis: "Sua leitura de hoje" ───────────────────────────
// Só a leitura; nada do Premium (sem passos, "Ajustar plano" ou mãos-livres).
const gratis = (day, opts = {}) => card(day, { free: true, ...opts, ctx: { goalLine: 'Nesse ritmo, você termina a Bíblia em abril de 2028.', readingMinutes: 15, ...opts.ctx } })
const gAntes = gratis({})
check('grátis, antes de ler', [gAntes.label, gAntes.title, gAntes.right, gAntes.line, gAntes.steps], ['Sua leitura de hoje', 'Gênesis 42', '15 min', 'Nesse ritmo, você termina a Bíblia em abril de 2028.', []])
check('grátis: "Ler agora" e o tempo de leitura', [gAntes.button.label, gAntes.button.action, gAntes.button.extras], ['Ler agora', 'read', [{ label: 'Meu tempo de leitura', action: 'goal' }]])
const gFeita = gratis({ reading: true })
check('grátis, leitura feita', [gFeita.kind, gFeita.label, gFeita.title, gFeita.next.title, gFeita.button.label], ['done', 'Leitura de hoje concluída', '32 minutos com Deus', 'Próxima leitura: Gênesis 43', 'Ler mais'])
const diaLivre = { stepDays: { ...stepDays, reading: semHoje } }
const gDescanso = gratis({}, diaLivre)
check('grátis, descanso: com o tempo de leitura à mão', [gDescanso.title, gDescanso.line, gDescanso.button.label, gDescanso.button.extras[0].action], ['Hoje é descanso', 'Você volta amanhã, com Gênesis 43.', 'Ler mesmo assim', 'goal'])
const gPausa = gratis({}, { ctx: { pausedUntil: '10 de janeiro' } })
check('grátis, em pausa', [gPausa.tone, gPausa.title, gPausa.line, gPausa.right], ['rest', 'Leitura em pausa', 'Sua pausa vai até 10 de janeiro. Descanse sem pressa.', null])
check('grátis, em pausa mas leu: o cartão de feito', gratis({ reading: true }, { ctx: { pausedUntil: '10 de janeiro' } }).kind, 'done')
check('grátis, "hoje não vou ler": descanso', [gratis({}, { ctx: { skippedToday: true } }).kind, gratis({ reading: true }, { ctx: { skippedToday: true } }).kind], ['rest', 'done'])
check('grátis, sem dia nenhum: escolher o tempo, não o Ajustar', (b => [b.label, b.action])(gratis({}, folga(nenhum)).button), ['Escolher meu tempo', 'goal'])
check('grátis: nenhum botão leva ao que é do Premium', [gAntes, gFeita, gDescanso, gPausa, gratis({}, folga(nenhum))].flatMap(c => [c.button, ...(c.button.extras ?? [])]).filter(b => ['plan', 'adjust', 'listen'].includes(b.action)), [])

// ── A frase e o versículo ───────────────────────────────────────────────
const frase = extra => homePhrase({ text: 'Hoje eu espero sem cobrar resposta.', date: '2026-12-28', todayKey: '2026-12-29', ...extra })
check('frase: no dia em que foi escrita, e nos outros', [frase({ date: '2026-12-29' }).label, frase().label, frase({ date: '2026-12-20' }).label, frase({ date: null }).label], ['Sua frase de hoje', 'Para levar com você', 'Para levar com você', 'Para levar com você'])
check('frase: nunca diz de que dia é', Object.keys(frase()), ['label', 'text', 'size', 'sizeWide'])
check('frase comprida: letra menor', [frase().size, frase({ text: 'a'.repeat(120) }).size, frase({ text: 'a'.repeat(300) }).size], [25, 20, 17])
check('sem frase, ou desligada no Perfil: o versículo toma o lugar', [frase({ text: '  ' }), frase({ visible: false }), homePhrase()], [null, null, null])
check('versículo: entre aspas, sem dobrar as que já vêm', [homeVerse({ text: 'O Senhor é o meu pastor.', ref: 'Salmos 23:1' }).text, homeVerse({ text: '“O Senhor é o meu pastor.”' }).text], ['“O Senhor é o meu pastor.”', '“O Senhor é o meu pastor.”'])
check('versículo que não carregou: nada', [homeVerse(null), homeVerse({ text: '' })], [null, null])

// ── Para você ───────────────────────────────────────────────────────────
const chaves = x => paraVoceRows(x).map(r => r.key)
const linha = (x, i = 0) => { const r = paraVoceRows(x)[i]; return r && [r.title, r.subtitle] }
const pedidos = extra => ({ any: true, active: 3, pending: 0, fromFriends: false, newPeople: 0, newRequests: 0, ...extra })
const resumo = { seen: false, period: '25 a 31 de agosto' }
const grupo = { read: 5, total: 12, passage: 'Gênesis 42' }
check('sem nada de verdade para dizer, o cartão some', [paraVoceRows({}), paraVoceRows({ free: true, requests: pedidos(), invite: true, group: grupo })], [[], []])
check('no máximo três linhas', chaves({ requests: pedidos({ pending: 2 }), group: grupo, summary: resumo, study: { title: 'Ansiedade', dayN: 2, dayTotal: 7 }, invite: true }), ['requests', 'group', 'summary'])
check('o que é para marcar vem antes e nunca é cortado', chaves({ challenge: { title: 'Romanos', ref: 'Romanos 8' }, activities: [1, 2, 3].map(n => ({ key: `activity:${n}` })), requests: pedidos({ pending: 2 }) }), ['challenge', 'activity:1', 'activity:2', 'activity:3'])
check('leitura do grupo: marcar e depois de marcada', [false, true].map(done => paraVoceRows({ challenge: { title: 'Romanos', ref: 'Romanos 8', dayTitle: 'Nenhuma condenação', done } })[0].right.kind), ['button', 'done'])
check('pedidos: quem orou por você', [linha({ requests: pedidos({ newRequests: 1, newPeople: 1 }) }), linha({ requests: pedidos({ newRequests: 1, newPeople: 3, pending: 2 }) })[0]], [['1 pessoa orou por você', 'Ver os pedidos de oração'], '3 pessoas oraram por você'])
check('pedidos: um e vários esperando', [linha({ requests: pedidos({ pending: 1 }) })[0], linha({ requests: pedidos({ pending: 2 }) })[0]], ['1 pedido espera a sua oração', '2 pedidos esperam a sua oração'])
check('grupo: só quando alguém já leu', [linha({ group: grupo }), chaves({ group: { ...grupo, read: 0 } })], [['5 de 12 já leram hoje', 'Desafio de leitura · Gênesis 42'], []])
check('resumo já visto some', chaves({ summary: { ...resumo, seen: true } }), [])
check('sem grupo: o convite, que dá para dispensar', paraVoceRows({ invite: true }).map(r => [r.key, r.right.kind]), [['invite', 'dismiss']])
check('grátis: só a semana e o resumo', chaves({ free: true, week: { done: 2, goal: 4, daysLeft: 5 }, summary: resumo, requests: pedidos({ pending: 2 }), group: grupo, invite: true, study: { title: 'x' } }), ['week', 'summary'])
const semanaGratis = week => linha({ free: true, week })?.[0]
check('grátis: a semana conforme o que falta', [semanaGratis({ done: 2, goal: 4, daysLeft: 5 }), semanaGratis({ done: 3, goal: 4, daysLeft: 1 }), semanaGratis({ done: 4, goal: 4, daysLeft: 0 })], ['Faltam 2 dias para fechar a semana', 'Falta 1 dia para fechar a semana', 'Você fechou a semana'])
check('grátis: antes do primeiro dia e sem tempo de fechar, a linha não aparece', [semanaGratis({ done: 0, goal: 4, daysLeft: 6 }), semanaGratis({ done: 1, goal: 4, daysLeft: 2 })], [undefined, undefined])

const lista = [
  { id: 'a', status: 'open', isMine: true, prayCount: 3, prayedToday: true },
  { id: 'b', status: 'open', prayedToday: false, prayCount: 9 },
  { id: 'c', status: 'open', isMine: true, prayCount: 1, prayedToday: false },
  { id: 'z', status: 'closed', isMine: true, prayCount: 5, prayedToday: false },
]
const contas = r => [r.active, r.pending, r.newPeople, r.newRequests]
check('pedidos: ativos, sem o "orei" de hoje e o que há de novo nos da pessoa', [contas(requestsSummary(lista, { a: 1, c: 1 })), contas(requestsSummary(lista, { a: 3, c: 1 })), contas(requestsSummary(lista))], [[3, 2, 2, 1], [3, 2, 0, 0], [3, 2, 0, 2]])
check('pedidos: sem lista, sem resumo', requestsSummary(null), null)

// ── Suas anotações ──────────────────────────────────────────────────────
check('anotações: nada guardado ainda', notesCard({ items: [] }), { empty: true, count: null, rows: [] })
const guardadas = [
  { type: 'aplicacao', id: 1, at: new Date(2026, 8, 1, 8).toISOString(), text: 'Ligo para o meu irmão.' },
  { type: 'pregacao', id: 2, at: new Date(2026, 7, 31, 20).toISOString(), title: 'A fé que espera' },
  { type: 'pregacao', id: 3, at: new Date(2026, 7, 20, 20).toISOString(), title: 'Graça' },
]
const notas = notesCard({ items: guardadas, now: HOJE, max: 4 })
check('anotações: conta tudo, mas a frase não se repete na lista; só a primeira é a "última"', [notas.count, notas.rows.map(r => r.title), notas.rows.map(r => r.sub.includes('última'))], ['3 guardadas', ['A fé que espera', 'Graça'], [true, false]])
check('anotações: no celular, uma linha', notesCard({ items: guardadas, now: HOJE }).rows.length, 1)

// ── Número na aba Comunidade (HANDOFF §7) ───────────────────────────────
check('número: 0 não aparece', messagesBadgeText(0), null)
check('número: 1', messagesBadgeText(1), '1')
check('número: 99', messagesBadgeText(99), '99')
check('número: 100 vira "99+"', messagesBadgeText(100), '99+')
check('número: valores estranhos não aparecem', [messagesBadgeText(undefined), messagesBadgeText(-3), messagesBadgeText(null)], [null, null, null])
check('rótulo da aba: sem mensagens, só o nome', communityTabLabel('Comunidade', 0), 'Comunidade')
check('rótulo da aba: "Comunidade, 9 mensagens novas"', communityTabLabel('Comunidade', 9), 'Comunidade, 9 mensagens novas')
check('rótulo da aba: singular e acima de 99 (o número real)', [communityTabLabel('Comunidade', 1), communityTabLabel('Comunidade', 120)], ['Comunidade, 1 mensagem nova', 'Comunidade, 120 mensagens novas'])
check('total = soma dos grupos', [totalUnreadMessages([{ unreadCount: 4 }, { unreadCount: 5 }, { unreadCount: 0 }, {}]), totalUnreadMessages([]), totalUnreadMessages(null)], [9, 0, 0])

// ── Em inglês ───────────────────────────────────────────────────────────
check('inglês: a semana', semana({}, { lang: 'en' }).map(d => d.letter), ['M', 'Today', 'W', 'T', 'F', 'S', 'S'])
check('inglês: a caminhada', [bibleSummary(exemplo, 'Gênesis', null, 'en', () => 'Genesis'), walkNumbers({ weeks: 1, seconds: 31500, books: 2, lang: 'en' }).map(n => n.label)], [{ title: '50 chapters read', lines: ['Genesis 41 of 50', '9 to go for the seal'] }, ['week on target', 'with God', 'books finished']])
check('inglês: os botões do plano', [planButton('before', 'en').label, ...planButton('before', 'en').extras.map(x => x.label)], ['Start', 'Adjust plan', 'Hands-free'])
check('inglês: feito', (c => [c.label, c.title, c.button.label])(card(completo, { lang: 'en' })), ["Today's plan is complete", '32 minutes with God', 'Read more'])
check('inglês: a frase', [frase({ lang: 'en' }).label, frase({ lang: 'en', date: '2026-12-29' }).label], ['To carry with you', "Today's phrase"])
const chavesDe = l => Object.keys(STRINGS[l].hojeTx).sort()
check('toda chave do Hoje existe em pt e em en', chavesDe('pt'), chavesDe('en'))

// ── A tela ──────────────────────────────────────────────────────────────
const home = src('screens/HomeScreen.jsx')
check('não há mais "Cumpri" no app', /Cumpri'|markPinnedApplicationFulfilled|stateOpen/.test(home + src('i18n/translations.js')), false)
check('abrir os pedidos zera a novidade do Hoje', src('screens/PrayerRequestsScreen.jsx').includes('markPrayersSeen('), true)
check('a Bíblia em destaque no rodapé e no menu lateral', ['components/BottomNav.jsx', 'components/Sidebar.jsx'].map(f => src(f).includes('featured')), [true, true])

if (failures > 0) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes do Hoje (parte pura) passaram.')
