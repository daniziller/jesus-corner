// test-desafio-entrada-unica.mjs — um jeito só de começar um desafio no
// grupo ("Propor um desafio" pergunta: escolher livros ou criar com IA) e o
// desafio criado com IA inteiro na tela Desafio (dias e progresso).
import { readFileSync } from 'node:fs'
import { challengeEntryOptions, aiChallengeView, aiChallengeDayRef } from '../src/comunidade/comunidadeMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let falhas = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { falhas++; console.log('  esperado:', JSON.stringify(expected), '\n  recebido:', JSON.stringify(actual)) }
}
const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// Quem pode o quê.
check('membro comum: só escolher livros', challengeEntryOptions({ isModerator: false, hasAI: true }), ['books'])
check('moderador sem Premium: só escolher livros', challengeEntryOptions({ isModerator: true, hasAI: false }), ['books'])
check('moderador com Premium: livros ou IA', challengeEntryOptions({ isModerator: true, hasAI: true }), ['books', 'ai'])

// O desafio com IA, dia a dia.
const dias = [
  { book: 'Mateus', bookEn: 'Matthew', chStart: 13, chEnd: 13, dayTitle: 'O semeador' },
  { book: 'Lucas', bookEn: 'Luke', chStart: 10, chEnd: 11 },
  { book: 'Lucas', bookEn: 'Luke', chStart: 15, chEnd: 15 },
  { book: 'Marcos', chStart: 4 },
]
const desafio = { id: 'c1', title: 'Parábolas', startsAt: '2026-12-18', days: dias }
const noDia = (a, m, d, h = 12) => new Date(a, m - 1, d, h)

const v = aiChallengeView(desafio, [0], noDia(2026, 12, 20))
check('dia 3 de 4: hoje é o índice 2', [v.total, v.todayIndex, v.today.book, v.today.status], [4, 2, 'Lucas', 'today'])
check('situação de cada dia', v.rows.map(r => r.status), ['done', 'missed', 'today', 'upcoming'])
check('progresso: 1 de 4', [v.done, v.percent], [1, 25])
check('hoje feito vira "done"', aiChallengeView(desafio, [0, 2], noDia(2026, 12, 20)).today.status, 'done')
check('tarde da noite ainda é o mesmo dia (data local)', aiChallengeView(desafio, [], noDia(2026, 12, 20, 23)).todayIndex, 2)
check('primeiro dia logo depois da meia-noite', aiChallengeView(desafio, [], noDia(2026, 12, 18, 0)).todayIndex, 0)
const antes = aiChallengeView(desafio, [], noDia(2026, 12, 17))
check('antes de começar: sem dia de hoje, tudo por vir', [antes.todayIndex, antes.today, antes.rows.every(r => r.status === 'upcoming')], [null, null, true])
const depois = aiChallengeView(desafio, [3], noDia(2026, 12, 25))
check('depois do fim: sem dia de hoje, o que faltou fica "missed"', [depois.todayIndex, depois.rows.map(r => r.status)], [null, ['missed', 'missed', 'missed', 'done']])
check('índices inválidos ou repetidos não contam', aiChallengeView(desafio, [0, 0, 9, -1, '1', null], noDia(2026, 12, 20)).done, 1)
check('sem desafio ou sem dias: nada', [aiChallengeView(null, []), aiChallengeView({ startsAt: '2026-12-18', days: [] }, [])], [null, null])
check('progresso nulo não quebra', aiChallengeView(desafio, null, noDia(2026, 12, 20)).done, 0)
check('dia sem chEnd lê um capítulo só', [v.rows[3].chEnd, aiChallengeDayRef(v.rows[3], 'pt')], [4, 'Marcos 4'])
check('referência: um capítulo, intervalo, inglês e inglês sem nome', [aiChallengeDayRef(v.rows[0], 'pt'), aiChallengeDayRef(v.rows[1], 'pt'), aiChallengeDayRef(v.rows[1], 'en'), aiChallengeDayRef(v.rows[3], 'en')], ['Mateus 13', 'Lucas 10-11', 'Luke 10-11', 'Marcos 4'])
check('título do dia', [v.rows[0].title, v.rows[1].title], ['O semeador', null])

// Ligações.
const tela = ler('src/components/comunidade/GrupoDesafio.jsx')
check('a tela Desafio mostra o desafio com IA inteiro', [/data-desafio="com-ia"/.test(tela), /aiChallengeView\(ai\.challenge, ai\.completed\)/.test(tela), /data-acao="marcar-hoje"/.test(tela)], [true, true, true])
check('sem conseguir os dias, ainda diz qual é o desafio', /current && !aiView[\s\S]{0,200}data-desafio="no-hoje"/.test(tela), true)
check('marcar o dia volta atrás se o servidor recusar', /await api\.aiMarkDay\(ai\.challenge\.id, index\)[\s\S]{0,200}completed: before/.test(tela), true)
check('"Propor um desafio" é a entrada única', [/onClick=\{startProposing\}/.test(tela), /proposing === 'kind'[\s\S]{0,120}<FolhaTipoDeDesafio/.test(tela), /kind === 'ai'[^\n]*onCreateWithAI\(\)/.test(tela)], [true, true, true])
check('sem caminho para a IA, não oferece a escolha', /challengeEntryOptions\(\{ isModerator, hasAI: hasAI && !!onCreateWithAI \}\)/.test(tela), true)
const app = ler('src/App.jsx')
check('"Criar com IA" abre a criação no grupo certo', /onCreateAiChallenge=\{groupId => \{ setAdminGroupId\(groupId\); navigateTo\('createChallenge'\) \}\}/.test(app), true)
check('a criação com IA continua só no Premium', /createChallenge: !session\.hasAI\s+\? <PremiumRequired/.test(app), true)
check('a tela do grupo repassa o Premium e o caminho', /<GrupoDesafio[^\n]*hasAI=\{hasAI\}[^\n]*onCreateWithAI=/.test(ler('src/screens/GroupsScreen.jsx')), true)

const chaves = ['challengeKindBooks', 'challengeKindBooksHint', 'challengeKindAi', 'challengeKindAiHint', 'aiDayOf', 'aiYouDid', 'aiMarkToday', 'aiTodayDone', 'aiNotStarted', 'aiDaysLabel', 'aiMarkDay', 'aiDay_done', 'aiDay_today', 'aiDay_upcoming', 'aiSeeAllDays']
for (const lang of ['pt', 'en']) check(`textos em ${lang}`, chaves.filter(k => !STRINGS[lang].community?.[k]), [])

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1) }
console.log('\nTudo certo.')
