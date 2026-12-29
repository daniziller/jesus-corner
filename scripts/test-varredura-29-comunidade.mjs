// Correções da varredura de 2026-12-29 na Comunidade: fim do desafio de
// leitura e passagem para o próximo, dois grupos ao mesmo tempo, falha de
// rede que parecia "não existe", recusa de quem está silenciado e avisos.
// node scripts/test-varredura-29-comunidade.mjs
import { readFileSync } from 'node:fs'
import { validateGroupGoalForm, defaultGroupGoalForm, groupDailyPlan, joinGroupReading, leaveGroupReading } from '../src/groups/groupGoalMath.js'
import { goalOver, openGoals, goalAllRead, takesPart, withNextGroup, withoutNextGroup, afterLeaving, nextGroupStep } from '../src/groups/groupReadingChoiceMath.js'
import { challengeState, challengeInvite } from '../src/groups/groupChallengeMath.js'
import { activityWhen, suggestErrorKey } from '../src/groups/groupActivitiesMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
const HOJE = '2026-12-29'
const hoje = new Date(2026, 11, 29, 10)
const meta = (groupId, startKey, endKey, books = ['Rute']) => ({ groupId, groupName: groupId, scope: 'books', books, startKey, endKey })
const counts = { Rute: 4 }
const tudo = new Set(['Rute:1', 'Rute:2', 'Rute:3', 'Rute:4'])

// ── O próximo desafio depois de um que acabou ──
const acabado = meta('a', '2026-10-01', '2026-11-30')
check('passou da data', goalOver(acabado, HOJE), true)
check('o último dia ainda vale', goalOver(meta('a', '2026-12-01', HOJE), HOJE), false)
const form = extra => validateGroupGoalForm({ scope: 'books', books: ['Rute'], startKey: HOJE, endKey: '2027-01-31', today: hoje, ...extra })
check('o próximo, começando hoje', form({ endedStartKey: '2026-10-01' }), null)
check('repetir o início do que acabou não vale (seria a mesma rodada)', form({ startKey: '2026-10-01', endedStartKey: '2026-10-01' }), 'sameRound')
check('mudar o desafio em andamento continua podendo manter o início', form({ startKey: '2026-10-01', keptStartKey: '2026-10-01' }), null)
check('formulário em branco começa hoje', defaultGroupGoalForm(hoje).startKey, HOJE)
const grupoMeta = ler('src/components/comunidade/GrupoMeta.jsx')
check('acabou: formulário em branco, com o início antigo barrado', grupoMeta.includes('initial={isNew ? null : goal} endedStartKey={over ? goal.startKey : null}'), true)
const inicio = ler('src/components/comunidade/GrupoInicio.jsx')
check('"Definir o próximo" para quem modera, mesmo com tudo lido, direto no formulário', /\{over && isModerator && <button[^\n]*onOpen\('newChallenge'\)/.test(inicio), true)
check('a tela do grupo abre o formulário', ler('src/screens/GroupsScreen.jsx').includes("startNew={view === 'newChallenge'}"), true)

// ── Falha de rede não é "sem desafio" nem "grupo indisponível" ──
check('GrupoMeta: falha tem tela própria', /setFailed\(true\)/.test(grupoMeta) && !/console\.error\('\[grupo\] meta', err\); setGoal\(null\)/.test(grupoMeta), true)
const telas = ler('src/screens/GroupsScreen.jsx')
check('tela do grupo: falha não vira null', telas.includes('setGoal(prev => prev ?? null)'), false)
check('lista de grupos: a Comunidade usa a que lança', telas.includes('loadMyGroups()') && !telas.includes('getMyGroups()'), true)
check('sem a lista: esqueleto ou tentar de novo, antes de "indisponível"', telas.indexOf('openGroupId && !loaded ?') > 0 && telas.indexOf('openGroupId && !loaded ?') < telas.indexOf('<GroupsEmptyState'), true)
check('a cada abertura, a tela do grupo vai ao destino', telas.includes('${openGroupView}:${openCount}:'), true)

// ── Desafio que acabou não entra no plano; tudo lido, volta ao plano ──
const b = meta('b', '2026-12-01', '2027-01-31')
check('só os abertos se escolhem', openGoals([acabado, b], HOJE).map(g => g.groupId), ['b'])
check('leu tudo', goalAllRead(b, tudo, counts), true)
check('falta um', goalAllRead(b, new Set(['Rute:1']), counts), false)
check('progresso ainda não chegou: não diz que leu', goalAllRead(b, null, counts), false)
const pronto = groupDailyPlan({ goal: b, completedSet: tudo, chapterCounts: counts, today: hoje })
check('voltou ao próprio plano com tudo lido: não é convidada de novo', challengeState({ goal: b, relation: 'ask', plan: pronto, todayKey: HOJE }).state, 'done')
check('…nem no Hoje', challengeInvite({ goals: [b], todayKey: HOJE, isDone: g => goalAllRead(g, tudo, counts) }), null)
check('quem não leu segue convidada', challengeInvite({ goals: [b], todayKey: HOJE, isDone: g => goalAllRead(g, new Set(), counts) })?.groupId, 'b')
const app = ler('src/App.jsx')
check('o App recusa desafio encerrado', /if \(goalOver\(goal, todayKey\)\) throw/.test(app), true)
check('com mais de um aberto, pergunta antes de gravar', ler('src/components/LeituraEmGrupo.jsx').includes('open.length > 1 ? setPicking(true)'), true)

// ── Dois grupos: segue no de agora até o próximo começar ──
const lendoA = joinGroupReading({ goal: b, groupId: 'b', current: { mode: 'canonical', customOrder: null, start: null } }).groupReading
const futuro = meta('c', '2027-01-10', '2027-02-10')
const comProximo = withNextGroup(lendoA, 'c')
check('o de agora continua sendo a leitura (app antigo lê o mesmo valor)', [comProximo.groupId, comProximo.saved], ['b', lendoA.saved])
check('voltar ao plano de antes continua funcionando', leaveGroupReading(comProximo).mode, 'canonical')
check('participa dos dois', [takesPart(comProximo, 'b'), takesPart(comProximo, 'c'), takesPart(comProximo, 'd'), takesPart(null, 'b')], [true, true, false, false])
const passo = (todayKey, goals = [b, futuro], groupReading = comProximo) => nextGroupStep({ groupReading, goals, todayKey })
check('antes do início: nada muda', passo('2027-01-09'), null)
check('no dia do início: começa', passo('2027-01-10')?.goal?.groupId, 'c')
check('o de agora acabou antes: volta ao próprio plano e espera', passo('2027-01-05', [meta('b', '2026-12-01', '2027-01-04'), futuro]), { kind: 'leave' })
check('esperando pelo próximo', afterLeaving(comProximo), { groupId: 'c', waiting: true })
check('sem próximo, sair não deixa nada', afterLeaving(lendoA), null)
check('o próximo deixou de existir: esquece', passo('2027-01-05', [b]), { kind: 'drop' })
check('lista vazia (sessão expirada): não esquece', passo('2027-01-05', []), null)
check('abriu o app só depois de o próximo acabar: esquece', passo('2027-03-01'), { kind: 'drop' })
check('desistir do próximo mantém o de agora', withoutNextGroup(comProximo), lendoA)
check('valor antigo, sem próximo: nada a fazer', passo('2027-01-10', [b, futuro], lendoA), null)
check('o App guarda o próximo sem sair do de agora', /withNextGroup\(groupReading, groupId\)/.test(app), true)

// ── Sugestões ──
check('silenciado: motivo certo', suggestErrorKey('Você não pode publicar neste grupo agora.'), 'errSilenced')
check('muitas esperando', suggestErrorKey('too_many_pending'), 'errPending')
check('grupo cheio', [suggestErrorKey('group_activities_full'), suggestErrorKey('group_studies_full')], ['errFull', 'errFull'])
check('outra falha', [suggestErrorKey('Failed to fetch'), suggestErrorKey(undefined)], ['actionFailed', 'actionFailed'])
for (const lang of ['pt', 'en']) for (const area of ['groupActivities', 'groupStudies']) check(`${lang}: ${area} tem os textos da recusa`, ['errSilenced', 'errPending', 'errFull', 'actionFailed'].every(k => STRINGS[lang][area][k]), true)
for (const sql of ['0130_estudos_da_igreja', '0131_desafios_da_igreja']) check(`${sql}: a recusa do banco é a que o app reconhece`, suggestErrorKey(ler(`supabase/migrations/${sql}.sql`).match(/raise exception '(Você não pode publicar[^']*)'/)?.[1]), 'errSilenced')
const sugestao = extra => ({ status: 'pending', startsOn: '2026-12-20', days: 7, mode: 'daily', myDays: [], ...extra })
check('data passou esperando aprovação', activityWhen(sugestao(), HOJE), 'Começa quando for aprovado · 7 dias')
check('data ainda por vir', activityWhen(sugestao({ startsOn: '2027-01-02' }), HOJE), 'Começa em 2 de janeiro · 7 dias')
const hook = ler('src/components/comunidade/useDesafiosDoGrupo.js')
check('"já fizeram hoje" se renova na virada do dia e sozinho', hook.includes('[groupId, todayKey]') && hook.includes('useAtualizarSozinho('), true)
check('Hoje avisa quando a marca não foi gravada', ler('src/screens/HomeScreen.jsx').includes("groupActivities.markFailed"), true)
const textos = JSON.stringify([STRINGS.pt.groupActivities, STRINGS.pt.groupStudies, STRINGS.en.groupActivities, STRINGS.en.groupStudies])
check('não promete aviso a todos (há limite por dia)', /recebem o aviso|is notified/.test(textos), false)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTodos os testes passaram.')
