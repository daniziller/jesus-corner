// Os desafios variados do grupo da igreja (migration 0131): oração, decorar
// um versículo, jejum, servir alguém e livre.
// node scripts/test-desafios-da-igreja.mjs
import { readFileSync } from 'node:fs'
import {
  ACTIVITY_KINDS, ACTIVITY_IDEAS, activityState, activityVerseRef, activityWhen, activityPeople, markLabels, activityGroups,
  activitiesOnToday, todayRow, withMark, newActivityForm, activityFormError, activityFromForm, versesIn, verseTextFrom, hideWords,
} from '../src/groups/groupActivitiesMath.js'
import { groupTiles } from '../src/comunidade/comunidadeMath.js'
import { paraHojeRows } from '../src/hoje/hojeMath.js'
import { noticeTarget } from '../src/notifications/noticesMath.js'
import { STRINGS as translations } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
const HOJE = '2026-12-29'
const d = extra => ({ id: 'a', groupId: 'g1', groupName: 'Igreja', kind: 'prayer', title: 'Orar', mode: 'daily', startsOn: '2026-12-27', days: 7, status: 'published', people: 0, peopleDone: 0, joined: false, myDays: [], ...extra })
const versiculo = extra => d({ kind: 'verse', mode: 'once', book: 'Filipenses', chapter: 4, verseStart: 6, verseEnd: 7, ...extra })

// ── Situação ──
const st = (extra, hoje = HOJE) => { const r = activityState(d(extra), hoje); return [r.status, r.dayNumber, r.endKey] }
check('em andamento, com o número do dia, virando o mês', st(), ['running', 3, '2027-01-02'])
check('o último dia ainda vale; no seguinte acabou', [st({}, '2027-01-02')[0], st({}, '2027-01-03')[0]], ['running', 'over'])
check('ainda não começou; esperando a liderança', [st({ startsOn: '2027-01-05' })[0], st({ status: 'pending' })[0]], ['upcoming', 'pending'])
check('todos os dias: a marca de ontem não vale hoje', [activityState(d({ myDays: ['2026-12-28'] }), HOJE).doneNow, activityState(d({ myDays: [HOJE] }), HOJE).doneNow], [false, true])
check('uma vez só: feito é feito', activityState(d({ mode: 'once', myDays: ['2026-12-27'] }), HOJE).doneNow, true)

// ── Textos ──
check('quando: o dia, e quantos a pessoa fez', [activityWhen(d(), HOJE), activityWhen(d({ joined: true, myDays: ['2026-12-27', '2026-12-28'] }), HOJE)], ['Dia 3 de 7', 'Dia 3 de 7 · você fez 2 dias'])
check('quando: uma vez só, até a data', [activityWhen(d({ mode: 'once' }), HOJE), activityWhen(d({ mode: 'once' }), '2027-01-02')], ['Até 2 de janeiro', 'Termina hoje'])
check('quando: por começar e terminado', [activityWhen(d({ startsOn: '2027-01-05' }), HOJE), activityWhen(d({ startsOn: '2026-12-01', joined: true, myDays: ['2026-12-02'] }), HOJE)], ['Começa em 5 de janeiro', 'Terminou em 7 de dezembro · você fez 1 dia'])
check('quando: em inglês', activityWhen(d({ joined: true, myDays: [HOJE] }), HOJE, 'en'), 'Day 3 of 7 · you did 1 day')
check('pessoas: só números', [activityPeople(d(), HOJE), activityPeople(d({ people: 8, peopleDone: 1 }), HOJE), activityPeople(d({ mode: 'once', people: 1, peopleDone: 1 }), HOJE)], ['Ninguém participa ainda', '8 pessoas participam · 1 já fez hoje', '1 pessoa participa · 1 já fez'])
check('a referência do versículo', [activityVerseRef(versiculo()), activityVerseRef(versiculo({ verseEnd: 6 }), 'en'), activityVerseRef(d())], ['Filipenses 4:6-7', 'Philippians 4:6', ''])
check('o botão diz o que a pessoa fez', [markLabels(d()).mark, markLabels(d({ mode: 'once' })).mark, markLabels(versiculo()).mark, markLabels(versiculo({ mode: 'daily' })).mark], ['Fiz hoje', 'Já fiz', 'Já sei de cor', 'Fiz hoje'])

// ── Listas ──
const lista = [d({ id: 'fim', startsOn: '2026-12-01' }), d({ id: 'novo' }), d({ id: 'futuro', startsOn: '2027-01-05' }), d({ id: 'meu', joined: true }), d({ id: 'feito', joined: true, myDays: [HOJE] }), d({ id: 'pend', status: 'pending' })]
const grupos = activityGroups(lista, HOJE)
check('cada um na sua parte', [grupos.pending, grupos.open, grupos.over].map(g => g.map(a => a.id)), [['pend'], ['novo', 'meu', 'feito', 'futuro'], ['fim']])
check('marcar não muda a ordem da lista', activityGroups(withMark(lista, 'novo', HOJE, true), HOJE).open.map(a => a.id), ['novo', 'meu', 'feito', 'futuro'])
check('no Hoje, só os que a pessoa escolheu, em andamento', activitiesOnToday(lista, HOJE).map(a => a.id), ['meu', 'feito'])
check('no Hoje, o de uma vez só sai no dia seguinte', [activitiesOnToday([versiculo({ joined: true, myDays: [HOJE] })], HOJE).length, activitiesOnToday([versiculo({ joined: true, myDays: ['2026-12-28'] })], HOJE).length], [1, 0])
const linha = todayRow(versiculo({ joined: true, title: 'Decorar' }), HOJE)
check('a linha do Hoje', linha, { key: 'activity:a', title: 'Decorar', subtitle: 'Filipenses 4:6-7 · Igreja · Até 2 de janeiro', right: { kind: 'button', label: 'Já sei de cor' } })
check('na lista "Para hoje", depois da leitura do grupo', paraHojeRows({ challenge: { title: 'x', ref: 'y' }, activities: [linha], verse: { text: 'v' } }).map(r => r.key), ['challenge', 'activity:a', 'verse', 'sermon'])
const marcada = withMark(lista, 'meu', HOJE, true).find(a => a.id === 'meu')
check('marcar e desmarcar mudam a conta uma vez', [marcada.myDays, marcada.peopleDone, withMark([marcada], 'meu', HOJE, true)[0].peopleDone, withMark([marcada], 'meu', HOJE, false)[0].peopleDone], [[HOJE], 1, 1, 0])

// ── Formulário ──
const form = (kind, extra) => ({ ...newActivityForm(kind, HOJE), ...extra })
check('cada tipo já traz duração e jeito de marcar', ACTIVITY_KINDS.map(k => [k.id, form(k.id).mode, form(k.id).days]), [['prayer', 'daily', 7], ['verse', 'once', 14], ['fasting', 'once', 7], ['serve', 'once', 7], ['free', 'daily', 7]])
const erro = (kind, extra) => activityFormError(form(kind, extra), HOJE)
check('o que falta', [erro('prayer'), erro('prayer', { title: 'x' }), erro('prayer', { title: 'x', startsOn: '2026-12-28' }), erro('prayer', { title: 'x', startsOn: '2027-08-01' }), erro('verse')], ['groupActivities.needsTitle', null, 'groupActivities.needsStart', 'groupActivities.startTooFar', 'groupActivities.needsVerse'])
check('versículos que existem, no máximo dez', [versesIn('Filipenses', 4), erro('verse', { book: 'Filipenses', chapter: '4', verseStart: '6', verseEnd: '24' }), erro('verse', { book: 'Filipenses', chapter: '4', verseStart: '1', verseEnd: '11' }), erro('verse', { book: 'Filipenses', chapter: '4', verseStart: '6' })], [23, 'groupActivities.badVerses', 'groupActivities.tooManyVerses', null])
const enviado = activityFromForm(form('verse', { book: 'Filipenses', chapter: '4', verseStart: '6', verseEnd: '7' }))
check('versículo: o nome sai da referência', [enviado.title, enviado.verseStart, enviado.verseEnd], ['Decorar Filipenses 4:6-7', 6, 7])
check('um dia só: marca-se uma vez; sem versículo nos outros tipos', [activityFromForm(form('prayer', { title: 'x', days: 1 })).mode, activityFromForm(form('prayer', { title: ' x ' })).title, activityFromForm(form('prayer', { title: 'x', book: 'Rute' })).book], ['once', 'x', null])

// ── Decorar ──
const livro = { 4: { verses: { 5: 'cinco', 6: 'seis e sete', 8: 'oito' } } }
check('o texto do trecho, com versículos juntos', [verseTextFrom(livro, versiculo()), verseTextFrom(livro, versiculo({ verseStart: 7, verseEnd: 8 })), verseTextFrom(null, versiculo())], ['seis e sete', 'seis e sete oito', ''])
const frase = 'Não vivam preocupados com coisa alguma.'
check('o treino esconde cada vez mais, com a primeira letra', [0, 1, 2, 3].map(n => hideWords(frase, n)), [frase, 'Não vivam p__________ com coisa a_____.'.replace('p__________', 'p' + '_'.repeat(8)), 'Não v____ p________ com c____ a_____.', 'N__ v____ p________ c__ c____ a_____.'])

// ── Quadro e aviso ──
const quadro = (activities, isModerator = false) => groupTiles({ prayers: [], comments: [], members: [], challenge: null, activities, isModerator }).find(q => q.id === 'activities') ?? null
check('quadro Desafios: some sem a 0131; nenhum; esperando a liderança', [quadro(null), quadro({ open: 0, pending: 1 }).sub.key, quadro({ open: 2, pending: 1 }, true).sub.key], [null, 'community.tileActivitiesNone', 'community.tileStudiesPendingOne'])
check('o aviso abre os desafios do grupo', noticeTarget({ type: 'group_activity', group_id: 'g1' }), { kind: 'group', groupId: 'g1', view: 'activities' })

// ── Textos ──
const pt = translations.pt.groupActivities, en = translations.en.groupActivities
check('os textos existem nos dois idiomas', Object.keys(pt).sort(), Object.keys(en).sort())
const telas = ['GrupoDesafiosVariados', 'FolhaNovoDesafio'].map(f => ler(`src/components/comunidade/${f}.jsx`)).join('')
check('toda chave usada na tela existe', [...telas.matchAll(/A\('(\w+)'/g)].map(m => m[1]).filter(k => !(k in pt)), [])
const porTipo = ACTIVITY_KINDS.flatMap(k => [`kind_${k.id}`, `kindSub_${k.id}`, `detailsPlaceholder_${k.id}`, ...(k.id === 'verse' ? [] : Array.from({ length: ACTIVITY_IDEAS }, (_, i) => `idea_${k.id}_${i + 1}`))])
check('…e as de cada tipo', porTipo.filter(k => !(k in pt)), [])
check('jejum: o cuidado com a saúde aparece ao criar e ao participar', (telas.match(/A\('fastingCare'\)/g) ?? []).length, 2)

// ── O desafio de leitura continua na frente ──
const inicio = ler('src/components/comunidade/GrupoInicio.jsx')
check('na tela do grupo, o de leitura vem antes', inicio.indexOf('data-grupo="leitura"') < inicio.indexOf('<DesafiosNoGrupo'), true)

// ── Banco ──
const sql = ler('supabase/migrations/0131_desafios_da_igreja.sql')
for (const tabela of ['group_activities', 'group_activity_members']) {
  check(`${tabela}: RLS ligado e ninguém grava direto`, [sql.includes(`alter table public.${tabela} enable row level security`), sql.includes(`revoke all on public.${tabela} from anon, authenticated`), new RegExp(`grant (insert|update|delete|all)[^;]*public\\.${tabela} `).test(sql)], [true, true, false])
  check(`${tabela}: vai no "baixar meus dados"`, ler('api/export-my-data.js').includes(`'${tabela}'`), true)
}
const funcoes = [...sql.matchAll(/create or replace function (public|private)\.(\w+)/g)].map(m => [m[1], m[2]])
check('toda função fecha para visitante', funcoes.filter(([esq, n]) => !new RegExp(`revoke all on function ${esq}\\.${n}\\([^)]*\\) from public, anon`).test(sql)), [])
check('toda função fixa o search_path', [funcoes.length, (sql.match(/^set search_path = ''$/gm) ?? []).length], [9, 9])
check('quem fez aparece em número: a função não devolve quem é', /returns table \([\s\S]*?\)\nlanguage/.exec(sql)[0].includes('user_id'), false)
check('as marcas: cada um vê só as próprias, sem exceção para quem modera', /on public\.group_activity_members\s+for select to authenticated\s+using \(user_id = \(select auth\.uid\(\)\)\)/.test(sql), true)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
