// A leitura do grupo é independente da leitura individual: a tela do grupo
// mostra o capítulo da META (pelo calendário dela), nunca o trecho do plano
// de quem abriu; o app pergunta antes de juntar as duas e a pessoa pode
// deixar separado. "Leitura da Bíblia" tem a parte "Leitura do grupo".
import { readFileSync } from 'node:fs'
import { groupGoalTodayChapter, groupReadingRelation } from '../src/groups/groupGoalMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${label}`)
  if (!ok) { falhas++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── O capítulo do grupo vem do calendário da meta ───────────────────────────
const contagem = { Rute: 4, Jonas: 4 }
const meta = { scope: 'books', books: ['Rute', 'Jonas'], startKey: '2026-12-01', endKey: '2026-12-08' } // 8 capítulos em 8 dias
const dia = (d, h = 12) => new Date(2026, 11, d, h, 0, 0)
const resumo = r => r && `${r.status}:${r.book} ${r.chapter}`
check('primeiro dia da meta: primeiro capítulo', resumo(groupGoalTodayChapter(meta, contagem, dia(1))), 'running:Rute 1')
check('…à meia-noite e às 23h do mesmo dia é o mesmo capítulo', [resumo(groupGoalTodayChapter(meta, contagem, dia(3, 0))), resumo(groupGoalTodayChapter(meta, contagem, dia(3, 23)))], ['running:Rute 3', 'running:Rute 3'])
check('passa para o livro seguinte', resumo(groupGoalTodayChapter(meta, contagem, dia(5))), 'running:Jonas 1')
check('último dia: último capítulo', resumo(groupGoalTodayChapter(meta, contagem, dia(8))), 'running:Jonas 4')
check('antes de começar: avisa e mostra o primeiro capítulo', resumo(groupGoalTodayChapter(meta, contagem, new Date(2026, 10, 20, 12))), 'upcoming:Rute 1')
check('depois do fim: meta encerrada', resumo(groupGoalTodayChapter(meta, contagem, dia(20))), 'ended:Jonas 4')
check('meta mais longa que os capítulos: o capítulo se repete, não pula', [1, 2, 3, 4].map(d => groupGoalTodayChapter({ ...meta, endKey: '2026-12-16' }, contagem, dia(d)).chapter), [1, 1, 2, 2])
check('meta mais curta: anda mais de um capítulo por dia', [1, 2].map(d => resumo(groupGoalTodayChapter({ ...meta, endKey: '2026-12-02' }, contagem, dia(d)))), ['running:Rute 1', 'running:Jonas 1'])
check('sem meta, sem datas ou sem capítulos: nada', [groupGoalTodayChapter(null, contagem, dia(1)), groupGoalTodayChapter({ ...meta, startKey: null }, contagem, dia(1)), groupGoalTodayChapter(meta, {}, dia(1))], [null, null, null])
check('não recebe (nem depende de) o plano de ninguém', groupGoalTodayChapter.length <= 3, true)

// ── A relação com o plano da pessoa ─────────────────────────────────────────
check('grupo sem meta: nada a perguntar', groupReadingRelation({ goal: null }), 'none')
check('meta nova: pergunta — nunca junta sozinho', groupReadingRelation({ goal: meta }), 'ask')
check('a pessoa escolheu ler com o grupo', groupReadingRelation({ goal: meta, readingWithThisGroup: true, keptSeparate: true }), 'mine')
check('a pessoa escolheu manter separado', groupReadingRelation({ goal: meta, keptSeparate: true }), 'separate')

// ── Estrutura ────────────────────────────────────────────────────────────────
const inicio = ler('src/components/comunidade/GrupoInicio.jsx')
check('a tela do grupo não recebe a leitura individual', /todaySession|todayReading\(/.test(inicio), false)
check('…usa o capítulo da meta', inicio.includes('groupGoalTodayChapter(goal'), true)
check('…tem as duas respostas e o caminho de volta', ['data-acao="ler-com-o-grupo"', 'data-acao="manter-separado"', "L('groupReadingMakeMine')"].map(x => inicio.includes(x)), [true, true, true])
const grupos = ler('src/screens/GroupsScreen.jsx')
check('GroupsScreen não repassa a sessão de hoje ao grupo', grupos.includes('todaySession'), false)
check('…e liga "ler com o grupo" à escolha de verdade', grupos.includes('onChooseGroupReading(groupId, chosen)'), true)
const app = ler('src/App.jsx')
check('App entrega a escolha à Comunidade e à Leitura da Bíblia', (app.match(/onChooseGroupReading=\{chooseGroupReading\}/g) ?? []).length >= 2, true)
const organizar = ler('src/screens/ReadingOrganizeScreen.jsx')
check('"Leitura da Bíblia" tem a parte Leitura do grupo', organizar.includes('<LeituraEmGrupo') && organizar.includes("L('groupReadingLabel')"), true)
check('…e lendo com o grupo não oferece trocar a ordem', organizar.includes('!inGroup && ORDER_OPTIONS.map') && organizar.includes('inGroup = !!session.groupReading && !session.groupReading.waiting'), true)
const guarda = ler('src/groups/groupReadingAskStore.js')
check('"manter separado" fica no aparelho, não na conta', guarda.includes('localStorage') && !guarda.includes('supabase'), true)

// ── Textos nos dois idiomas ─────────────────────────────────────────────────
const chaves = ['groupReadingLabel', 'groupReading_running', 'groupReading_upcoming', 'groupReading_ended', 'groupReadingNone', 'groupReadingSet', 'groupReadingAskTitle', 'groupReadingAskText', 'groupReadingYes', 'groupReadingKeep', 'groupReadingIsMine', 'groupReadingSeparate', 'groupReadingMakeMine', 'groupReadingFailed']
for (const lang of ['pt', 'en']) {
  check(`textos da tela do grupo (${lang})`, chaves.filter(k => !STRINGS[lang].community[k]), [])
  check(`textos da Leitura da Bíblia (${lang})`, ['groupReadingLabel', 'orderFromGroup'].filter(k => !STRINGS[lang].readingOrganize[k]), [])
}

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
