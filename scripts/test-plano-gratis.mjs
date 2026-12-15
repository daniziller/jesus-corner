// Testa planoGratisMath.js — a aba Meu Plano do grátis: as próximas
// leituras dia a dia. Roda com `node` puro (arquivo sem I/O).
import { upcomingReadings, upcomingRowsText, planDayLabel, sessionMinutes, goalStatusText } from '../src/meuPlano/planoGratisMath.js'

let failures = 0
function check(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`OK  ${label}`)
  else { failures++; console.error(`FALHOU  ${label}\n   esperado ${e}\n   veio     ${a}`) }
}

const TODOS = Array(7).fill(true)
const UTEIS = [true, true, true, true, true, false, false]
// Terça, 15 de dezembro de 2026.
const HOJE = new Date(2026, 11, 15, 10, 30)
const S = ['Gênesis 1–4', 'Gênesis 5–8', 'Gênesis 9–11', 'Gênesis 12–15', 'Gênesis 16–18', 'Gênesis 19–21']
  .map((title, i) => ({ title, titleEn: title.replace('Gênesis', 'Genesis'), words: 1900 + i * 100 }))
const keys = rows => rows.map(r => (r.kind === 'pause' ? `pausa ${r.startKey}>${r.endKey}` : `${r.dateKey} ${r.session.title}`))

// ── Uma leitura por dia de leitura ──
check('todos os dias: começa hoje e segue dia a dia',
  keys(upcomingReadings({ sessions: S.slice(0, 3), weeklyDays: TODOS, from: HOJE })),
  ['2026-12-15 Gênesis 1–4', '2026-12-16 Gênesis 5–8', '2026-12-17 Gênesis 9–11'])
check('a primeira linha é a de hoje', upcomingReadings({ sessions: S, weeklyDays: TODOS, from: HOJE })[0].isToday, true)
check('leitura de hoje já feita: a fila começa amanhã',
  keys(upcomingReadings({ sessions: S.slice(0, 2), weeklyDays: TODOS, from: HOJE, skipToday: true })),
  ['2026-12-16 Gênesis 1–4', '2026-12-17 Gênesis 5–8'])
check('seg a sex: pula sábado e domingo',
  keys(upcomingReadings({ sessions: S.slice(0, 5), weeklyDays: UTEIS, from: HOJE })),
  ['2026-12-15 Gênesis 1–4', '2026-12-16 Gênesis 5–8', '2026-12-17 Gênesis 9–11', '2026-12-18 Gênesis 12–15', '2026-12-21 Gênesis 16–18'])
check('hoje fora dos dias de leitura: começa no próximo dia marcado',
  keys(upcomingReadings({ sessions: S.slice(0, 1), weeklyDays: [false, false, true, false, false, false, false], from: HOJE })),
  ['2026-12-16 Gênesis 1–4'])
check('sem dias marcados ou sem sessões: nada',
  [upcomingReadings({ sessions: S, weeklyDays: Array(7).fill(false), from: HOJE }).length, upcomingReadings({ sessions: [], weeklyDays: TODOS, from: HOJE }).length], [0, 0])

// ── Pausas ──
const PAUSA = [{ startKey: '2026-12-17', endKey: '2026-12-20' }]
check('uma pausa no caminho vira uma linha e a leitura volta depois dela',
  keys(upcomingReadings({ sessions: S.slice(0, 4), weeklyDays: TODOS, pauses: PAUSA, from: HOJE })),
  ['2026-12-15 Gênesis 1–4', '2026-12-16 Gênesis 5–8', 'pausa 2026-12-17>2026-12-20', '2026-12-21 Gênesis 9–11', '2026-12-22 Gênesis 12–15'])
check('hoje dentro da pausa: a pausa abre a lista',
  keys(upcomingReadings({ sessions: S.slice(0, 1), weeklyDays: TODOS, pauses: [{ startKey: '2026-12-10', endKey: '2026-12-18' }], from: HOJE })),
  ['pausa 2026-12-10>2026-12-18', '2026-12-19 Gênesis 1–4'])
check('pausa que já passou não aparece',
  keys(upcomingReadings({ sessions: S.slice(0, 1), weeklyDays: TODOS, pauses: [{ startKey: '2026-12-01', endKey: '2026-12-05' }], from: HOJE })),
  ['2026-12-15 Gênesis 1–4'])

// ── Textos ──
check('Hoje, Amanhã e a data curta',
  [planDayLabel(HOJE, 'pt', HOJE), planDayLabel(new Date(2026, 11, 16), 'pt', HOJE), planDayLabel(new Date(2026, 11, 18), 'pt', HOJE)],
  ['Hoje', 'Amanhã', 'Sex., 18 de dez.'])
check('minutos da sessão pelas palavras', [sessionMinutes({ words: 1949 }), sessionMinutes({ words: 20 }), sessionMinutes({})], [19, 1, null])
const linhas = upcomingRowsText(upcomingReadings({ sessions: S.slice(0, 3), weeklyDays: TODOS, pauses: PAUSA, from: HOJE }), 'pt', HOJE)
check('linhas prontas: dia, trecho e minutos',
  linhas.map(l => [l.kind, l.day, l.title, l.right]),
  [['reading', 'Hoje', 'Gênesis 1–4', '19 min'], ['reading', 'Amanhã', 'Gênesis 5–8', '20 min'], ['pause', 'Pausa', '17 de dez. a 20 de dez.', ''], ['reading', 'Seg., 21 de dez.', 'Gênesis 9–11', '21 min']])
check('em inglês usa o título em inglês',
  upcomingRowsText(upcomingReadings({ sessions: S.slice(0, 1), weeklyDays: TODOS, from: HOJE }), 'en', HOJE)[0].title, 'Genesis 1–4')

// ── Situação da meta ──
check('em dia', goalStatusText({ progress: { status: 'onTrack' } }), 'Você está em dia com a meta.')
check('atrás 1 dia', goalStatusText({ progress: { status: 'behind', daysBehind: 1 } }), 'Você está 1 dia de leitura atrás. Ajuste a meta ou leia um pouco mais.')
check('atrás 3 dias', goalStatusText({ progress: { status: 'behind', daysBehind: 3 } }), 'Você está 3 dias de leitura atrás. Ajuste a meta ou leia um pouco mais.')
check('em pausa ganha de "atrás"', goalStatusText({ progress: { status: 'behind', daysBehind: 3 }, pausedUntil: '10 de janeiro de 2027' }), 'Leitura em pausa até 10 de janeiro de 2027.')
check('prazo passou', goalStatusText({ progress: { status: 'late' } }), 'O prazo da meta passou. Escolha um prazo novo.')
check('tudo lido', goalStatusText({ progress: { status: 'done' }, pausedUntil: 'x' }), 'Meta cumprida: você leu tudo.')
check('sem meta: nada', goalStatusText({ progress: null }), '')

if (failures) { console.error(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTudo certo.')
