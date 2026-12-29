// O desafio de leitura do grupo em evidência: um botão por situação na tela
// do grupo, convite e marca no Hoje, atraso com tom de ajuda e aviso no sino.
// node scripts/test-desafio-em-evidencia.mjs
import { readFileSync } from 'node:fs'
import { challengeState, catchUpLine, challengeOnToday, challengeInvite } from '../src/groups/groupChallengeMath.js'
import { groupDailyPlan, chaptersADay, groupGoalStamp, groupScheduleLine } from '../src/groups/groupGoalMath.js'
import { noticeTarget } from '../src/notifications/noticesMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

const goal = { groupId: 'g1', scope: 'books', books: ['Rute', 'Jonas'], startKey: '2027-03-01', endKey: '2027-03-04' }
const counts = { Rute: 4, Jonas: 4 }
const plano = (lidos, n, extra = {}) => groupDailyPlan({ goal, completedSet: new Set(lidos), chapterCounts: counts, today: new Date(2027, 2, n, 15), doneAtDayStart: 0, ...extra })
const chave = n => `2027-03-${String(n).padStart(2, '0')}`
const situacao = (relation, lidos, n, extra) => challengeState({ goal, relation, plan: plano(lidos, n, extra), todayKey: chave(n) })
const rute = [1, 2].map(n => `Rute:${n}`)

// ── Um botão por situação ──
check('sem desafio', challengeState({ goal: null, relation: 'none' }).state, 'none')
check('não respondeu: participar, nunca "ler"', situacao('ask', [], 1), { state: 'invite' })
check('…mesmo com o progresso ainda carregando', challengeState({ goal, relation: 'ask', plan: null, todayKey: chave(1) }).state, 'invite')
check('…e depois da data final não convida mais', situacao('ask', [], 9).state, 'ended')
check('participa: a parte de HOJE dela, não o capítulo do calendário', situacao('mine', [], 2), { state: 'today', ranges: [{ book: 'Rute', from: 1, to: 3 }], next: { dateKey: chave(3), isToday: false, count: 3, ranges: [{ book: 'Rute', from: 4, to: 4 }, { book: 'Jonas', from: 1, to: 2 }] } })
check('separado do plano: também a parte dela', situacao('separate', [], 1).state, 'today')
const feita = situacao('mine', rute, 1)
check('fez a parte de hoje: diz que está feita e qual é a próxima', [feita.state, feita.next.dateKey], ['todayDone', chave(2)])
check('hoje não é dia de leitura dela', situacao('mine', [], 1, { weeklyDays: [false, true, false, false, false, false, false] }).state, 'next')
check('leu tudo', situacao('mine', [1, 2, 3, 4].flatMap(n => [`Rute:${n}`, `Jonas:${n}`]), 2).state, 'done')
check('o prazo acabou', situacao('mine', rute, 9).state, 'ended')
check('ainda vai começar', challengeState({ goal, relation: 'mine', plan: groupDailyPlan({ goal, completedSet: new Set(), chapterCounts: counts, today: new Date(2027, 1, 20) }), todayKey: '2027-02-20' }).state, 'waiting')
check('participa, progresso carregando: não inventa', challengeState({ goal, relation: 'mine', plan: null, todayKey: chave(1) }).state, 'loading')

// ── Quanto por dia, sem casas decimais ──
check('capítulos por dia', [0.3, 1, 1.7, 2, 2.0000000001, 5.2].map(n => chaptersADay(n)), ['1 capítulo', '1 capítulo', '1 a 2 capítulos', '2 capítulos', '2 capítulos', '5 a 6 capítulos'])
check('em inglês', chaptersADay(1.7, 'en'), '1 to 2 chapters')
check('sem conta, sem texto', [chaptersADay(0), chaptersADay(undefined)], ['', ''])

// ── Atraso com tom de ajuda ──
const atraso = plano([], 3)
check('diz o que fazer para terminar junto', catchUpLine(atraso), 'Para terminar junto com o grupo em 4 de março de 2027, leia 4 capítulos por dia de leitura.')
check('fora do andamento, nada', [catchUpLine(null), catchUpLine(plano([], 9))], ['', ''])
check('Hoje: atrasada, a linha é essa', challengeOnToday({ plan: atraso, schedule: { status: 'behind' }, groupName: 'Igreja' }).behind, true)
check('ninguém lê "dias de atraso" no desafio', [groupScheduleLine({ status: 'behind', chaptersBehind: 1, daysBehind: 9 }), ...['pt', 'en'].flatMap(l => Object.entries(STRINGS[l].groupGoal).filter(([k]) => !k.startsWith('panel')).map(([, v]) => v))].filter(v => /atrás do grupo|behind the group/.test(v)), [])

// ── Convite no Hoje ──
const convite = extra => challengeInvite({ goals: [goal], todayKey: chave(1), ...extra })?.groupId ?? null
check('convida quem não respondeu', convite(), 'g1')
check('não convida quem já lê com um grupo, mantém separado, ou depois da data', [convite({ readingGroupId: 'g2' }), convite({ isSeparate: () => true }), convite({ todayKey: '2027-03-05' })], [null, null, null])
check('"Agora não" vale para este desafio', convite({ dismissed: { g1: groupGoalStamp(goal) } }), null)
check('…e rodada nova convida de novo', convite({ dismissed: { g1: groupGoalStamp({ ...goal, startKey: '2027-01-01' }) } }), 'g1')

// ── Ligações ──
const inicio = ler('src/components/comunidade/GrupoInicio.jsx')
check('o desafio vem antes da apresentação e do aviso da liderança', inicio.indexOf('data-grupo="leitura"') < inicio.indexOf('data-grupo="igreja"'), true)
check('participar vem antes de ler', inicio.indexOf('data-acao="ler-com-o-grupo"') < inicio.indexOf('data-acao="ler-minha-parte"'), true)
check('o botão de ler nunca é o capítulo do calendário', /data-acao="ler-do-grupo"/.test(inicio), false)
const app = ler('src/App.jsx')
check('App: o convite espera saber os grupos e a escolha, e é do Premium', /const inviteGoal = hasPremium && groupGoalProgress/.test(app), true)
check('o aviso de desafio novo abre o grupo', noticeTarget({ type: 'group_challenge', group_id: 'g1' }), { kind: 'group', groupId: 'g1' })
for (const lang of ['pt', 'en']) {
  const usadas = [...inicio.matchAll(/L\((?:[^()'?]*\? )?'(\w+)'(?: : '(\w+)')?/g)].flatMap(m => [m[1], m[2]]).filter(Boolean)
  check(`toda chave usada na tela do grupo existe (${lang})`, usadas.filter(k => !(k in STRINGS[lang].community)), [])
  check(`um nome só: Desafio de leitura (${lang})`, new Set([STRINGS[lang].community.groupReadingLabel, STRINGS[lang].groupGoal.title, STRINGS[lang].readingOrganize.groupReadingLabel]).size, 1)
}

// ── Banco ──
const sql = ler('supabase/migrations/0130_estudos_da_igreja.sql')
const antes = /create or replace function public\.set_group_reading_goal\([\s\S]*?\n\$\$;\n/
const nova = antes.exec(sql)[0], velha = antes.exec(ler('supabase/migrations/0125_sala_painel_e_limite_da_leitura_do_grupo.sql'))[0]
check('set_group_reading_goal: igual à 0125, mais o aviso', nova.replace(/\n  -- Desafio novo ou rodada nova[\s\S]*?end if;\n/, ''), velha)
check('avisa em desafio novo e em rodada nova, no máximo uma vez por dia', [/if old_start is null or old_start <> p_starts_on then\n    perform private\.notify_group_challenge/.test(nova), /n\.type = 'group_challenge'[\s\S]{0,120}interval '1 day'/.test(sql)], [true, true])

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
