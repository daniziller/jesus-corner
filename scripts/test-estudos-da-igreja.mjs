// Os estudos sugeridos no grupo da igreja (migration 0130).
// node scripts/test-estudos-da-igreja.mjs
import { readFileSync } from 'node:fs'
import { studyForGroup, suggestableStudies, groupStudyPreview, publishedStudies, pendingStudies, newestStudyFor } from '../src/groups/groupStudiesMath.js'
import { groupTiles } from '../src/comunidade/comunidadeMath.js'
import { noticeTarget } from '../src/notifications/noticesMath.js'
import { STRINGS as translations } from '../src/i18n/translations.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK ' : 'FALHOU'} ${label}${ok ? '' : ` — veio ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`}`)
}
const ler = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

// ── O que vai para o grupo ──
const meu = { id: 'ai-1', title: ' Perdão ', overview: 'v', format: 'thematic', scope: 'minha briga com…', sessions: [
  { id: 1, book: 'Mateus', chStart: 18, chEnd: 18, reason: 'r', answer: 'resposta íntima', draft: 'rascunho', completedAt: 'x', previousAnswers: [{ answer: 'outra' }] },
  { id: 2, book: 'Rute', chStart: 1, reason: 'q' },
  { id: 3, title: 'sem texto' },
] }
check('vai só o roteiro: nada do que a pessoa escreveu, nem o assunto que ela digitou', studyForGroup(meu), { title: 'Perdão', overview: 'v', format: 'thematic', passages: [{ book: 'Mateus', chStart: 18, chEnd: 18, reason: 'r' }, { book: 'Rute', chStart: 1, chEnd: 1, reason: 'q' }] })
check('estudo sem dia com texto da Bíblia não dá para sugerir', [studyForGroup({ title: 'Antigo', sessions: [{ title: 'a' }] }), studyForGroup({ title: ' ', passages: meu.sessions }), studyForGroup(null)], [null, null, null])
const lista = suggestableStudies({ mine: [meu, { ...meu, id: 'grupo-9' }], readyMade: [{ id: 'p1', title: 'Filipenses', passages: [{ book: 'Filipenses', chStart: 1, chEnd: 1 }] }] })
check('para sugerir: os meus primeiro, depois os prontos; cópia de estudo de grupo não volta', lista.map(r => [r.id, r.origin, r.days]), [['mine:ai-1', 'mine', 2], ['ready:p1', 'ready', 1]])
check('sem nada para sugerir, lista vazia', suggestableStudies(), [])

// ── Fazer o estudo ──
const doGrupo = { id: 'u1', title: 'Rute', overview: '', format: 'book', passages: [{ book: 'Rute', chStart: 1, chEnd: 2, reason: 'r' }] }
const previa = groupStudyPreview(doGrupo, 'g1')
check('a prévia tem id fixo (abrir de novo continua a cópia) e não gasta a cota de estudos', [previa.sourceStudyId, previa.origin, previa.groupStudyId, previa.fromPublicBank ?? false], ['grupo-u1', 'group', 'u1', false])
check('…com os dias montados', previa.sessions.map(d => [d.book, d.chStart, d.chEnd, d.words > 0]), [['Rute', 1, 2, true]])

// ── Listas e destaque ──
const agora = new Date('2026-12-29T12:00:00Z')
const st = (id, extra) => ({ id, status: 'published', startedByMe: false, isMine: false, createdAt: '2026-12-20T12:00:00Z', ...extra })
const todos = [st('a'), st('b', { createdAt: '2026-12-28T12:00:00Z' }), st('c', { status: 'pending', createdAt: '2026-12-29T10:00:00Z' })]
check('publicados e esperando ficam separados', [publishedStudies(todos).map(x => x.id), pendingStudies(todos).map(x => x.id)], [['a', 'b'], ['c']])
check('destaque: o mais novo publicado', newestStudyFor(todos, agora).id, 'b')
check('destaque: some depois de começar, se fui eu que sugeri, ou passado um mês', [newestStudyFor([st('a', { startedByMe: true })], agora), newestStudyFor([st('a', { isMine: true })], agora), newestStudyFor([st('a', { createdAt: '2026-11-01T00:00:00Z' })], agora), newestStudyFor(null, agora)], [null, null, null, null])

const quadros = (studies, isModerator = false) => groupTiles({ prayers: [], comments: [], members: [], challenge: null, studies, isModerator }).find(q => q.id === 'studies') ?? null
check('quadro Estudos: some enquanto carrega ou sem a 0130', quadros(null), null)
check('quadro Estudos: nenhum, e quantos', [quadros([]).sub.key, quadros(todos).value, quadros(todos).sub.key], ['community.tileStudiesNone', 2, 'community.tileStudiesMany'])
check('quem modera vê primeiro o que espera aprovação', quadros(todos, true).sub, { key: 'community.tileStudiesPendingOne', vars: { n: 1 } })
check('o aviso abre a parte Estudos do grupo', noticeTarget({ type: 'group_study', group_id: 'g1' }), { kind: 'group', groupId: 'g1', view: 'studies' })

// ── Textos ──
const chaves = o => Object.keys(o).sort()
check('os textos existem nos dois idiomas', chaves(translations.pt.groupStudies ?? {}), chaves(translations.en.groupStudies ?? {}))
const tela = ler('src/components/comunidade/GrupoEstudos.jsx')
const usadas = [...tela.matchAll(/S\('(\w+)'/g)].map(m => m[1])
check('toda chave usada na tela existe', usadas.filter(k => !(k in translations.pt.groupStudies)), [])

// ── Ligações ──
const app = ler('src/App.jsx')
check('a Comunidade continua só no Premium', /!hasPremium \? <PremiumRequired feature="groups"/.test(app), true)
check('começar o estudo conta a pessoa no grupo', /if \(draft\.groupStudyId\) \{[\s\S]{0,200}startGroupStudy\(draft\.groupStudyId\)/.test(app), true)
check('a tela do grupo mostra o aviso da liderança e o estudo novo', ['data-aviso-da-lideranca', 'data-grupo="estudo-novo"'].every(x => ler('src/components/comunidade/GrupoInicio.jsx').includes(x)), true)

// ── Banco ──
const sql = ler('supabase/migrations/0130_estudos_da_igreja.sql')
for (const tabela of ['group_studies', 'group_study_members']) {
  check(`${tabela}: RLS ligado e ninguém grava direto`, [sql.includes(`alter table public.${tabela} enable row level security`), sql.includes(`revoke all on public.${tabela} from anon, authenticated`), new RegExp(`grant (insert|update|delete|all)[^;]*public\\.${tabela} `).test(sql)], [true, true, false])
}
const funcoes = [...sql.matchAll(/create or replace function (public|private)\.(\w+)/g)].map(m => [m[1], m[2]])
check('as funções', funcoes.map(f => f.join('.')), ['private.clean_study_days', 'private.notify_group_study', 'public.get_group_studies', 'public.suggest_group_study', 'public.publish_group_study', 'public.remove_group_study', 'public.start_group_study', 'private.notify_group_challenge', 'public.set_group_reading_goal'])
check('toda função fecha para visitante', funcoes.filter(([esq, n]) => !new RegExp(`revoke all on function ${esq}\\.${n}\\([^)]*\\) from public, anon`).test(sql)), [])
check('toda função fixa o search_path', (sql.match(/^set search_path = (''|public)$/gm) ?? []).length, funcoes.length)
check('quem participa aparece em número: a função não devolve quem é', /returns table \([\s\S]*?\)\nlanguage/.exec(sql)[0].includes('user_id'), false)

if (failures) { console.log(`\n${failures} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
