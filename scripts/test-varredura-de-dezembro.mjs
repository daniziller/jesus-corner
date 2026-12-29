// Varredura de 2026-12-20: os defeitos achados entre as funções do app
// (cobrança, leitura do grupo, plano, mãos-livres, Hoje) e as decisões
// A–C (migration 0124: rodada nova, painel só de quem lê a leitura do
// grupo, barra "já leram" pela leitura do grupo).
import { readFileSync } from 'node:fs'
import { joinGroupReading, leaveGroupReading, groupRereadOnJoin, groupRereadOnLeave } from '../src/groups/groupGoalMath.js'
import { challengeOnToday } from '../src/groups/groupChallengeMath.js'
import { mergeGroupReadingPrefs } from '../src/groups/groupReadingPrefsMath.js'
import { nextReadingMinutes } from '../src/plan/readingTimes.js'
import { clampMinutes, MAX_MINUTES } from '../src/meuPlano/ajustarMath.js'
import { DAILY_MINUTES_MAX } from '../src/plan/readingGoalMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failed = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? 'OK' : 'FALHOU'} — ${label}`)
  if (!ok) { failed++; console.log('   esperado:', JSON.stringify(expected), '\n   veio:    ', JSON.stringify(actual)) }
}
const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const app = src('src/App.jsx')

// ── Cobrança ──
const apple = src('api/verify-apple-purchase.js')
check('1 transferência Apple: só cancela assinatura da Apple (não Stripe/Play, não vitalícia)',
  /\.eq\('billing_provider', 'apple'\)/.test(apple) && /apple_original_transaction_id: null/.test(apple), true)
check('1 compra de teste fora da lista: 403 sandbox_not_allowed', apple.includes("'sandbox_not_allowed'"), true)
const audio = src('api/bible-audio.js')
check('2 áudio gravado exige Premium no servidor', /fetchEntitlement/.test(audio) && /if \(!ent\.hasPremium\) return res\.status\(403\)/.test(audio), true)
const checkout = src('api/create-checkout-session.js')
check('3 dois convites com desconto: pega o maior, sem quebrar', /order\('discount_percent', \{ ascending: false, nullsFirst: false \}\)/.test(checkout) && /\.limit\(1\)/.test(checkout) && !/maybeSingle\(\)[\s\S]{0,40}pendingDiscount/.test(checkout), true)
const subs = src('src/billing/subscriptionStore.js')
check('4 com assinatura ativa em outra loja, não abre a compra', (subs.match(/refuseIfOtherStoreActive\('(apple|google_play)'\)/g) ?? []).length, 2)
check('5 erro final da Apple fecha a transação (não fica tentando para sempre)', /APPLE_FINAL_ERRORS = new Set\(\['sandbox_not_allowed', 'unknown_product'\]\)/.test(subs), true)
for (const lang of ['pt', 'en']) {
  check(`texto da compra de teste (${lang})`, typeof STRINGS[lang].billing.sandboxNotAllowed, 'string')
}

// ── Leitura do grupo: falha de rede não vira "não leu nada" ──
const goalStore = src('src/groups/groupGoalStore.js')
check('6 progresso: só "tabela não existe" vira vazio; outro erro lança', /error\.code === '42P01' \|\| error\.code === 'PGRST205'\) return \{\}\s*throw/.test(goalStore), true)
check('7 capítulo lido antes de carregar as leituras dos grupos fica na fila', /pendingGroupKeysRef\.current = \[\.\.\.pendingGroupKeysRef\.current, \.\.\.doneKeys\]/.test(app), true)

// ── Preferências por conta no aparelho e sem rede ──
const ask = src('src/groups/groupReadingAskStore.js')
check('12 cada conta tem as próprias chaves no aparelho', /export function setGroupReadingOwner\(userId\)/.test(ask) && /const k = base => \(owner \? `\$\{base\}:\$\{owner\}` : base\)/.test(ask) && !/localStorage\.\w+Item\((KEY|DAYS_KEY|DAY_START_KEY|MARKED_KEY|PENDING_KEY)[,)]/.test(ask), true)
check('12 o App diz quem está logado', app.includes('setGroupReadingOwner(authUser?.id ?? null)'), true)
check('13 escolha feita sem rede vence a da conta',
  mergeGroupReadingPrefs({ g1: { separate: false }, g2: { separate: false } }, { g1: { separate: true }, g2: { separate: true } }, ['g1']),
  { g1: { separate: true }, g2: { separate: false } })
check('13 telas do grupo releem quando a conta traz escolhas novas', /key=\{`\$\{openGroupId\}:[^`]*\$\{session\.groupPrefsVersion \?\? 0\}`\}/.test(src('src/screens/GroupsScreen.jsx')), true)

// ── 9 e 10: entrar e sair da leitura do grupo ──
const goal = { scope: 'books', books: ['Rute', 'Jonas'], startKey: '2026-12-01', endKey: '2027-01-31' }
const j = joinGroupReading({ goal, groupId: 'g1', current: { mode: 'canonical', customOrder: null, start: { book: 'Mateus', chapter: 5 } } })
check('10 entrar guarda o ponto de partida pessoal', j.groupReading.saved.start, { book: 'Mateus', chapter: 5 })
check('10 sair devolve o ponto de partida', leaveGroupReading(j.groupReading).start, { book: 'Mateus', chapter: 5 })
check('10 trocando de grupo, continua o ponto de antes do primeiro', joinGroupReading({ goal, groupId: 'g2', current: { mode: 'custom', customOrder: ['Rute'], start: null }, previous: j.groupReading }).groupReading.saved.start, { book: 'Mateus', chapter: 5 })
check('10 ponto inválido não é guardado', joinGroupReading({ goal, groupId: 'g1', current: { start: { book: 'Rute', chapter: 0 } } }).groupReading.saved.start, null)
check('10 na leitura do grupo o plano começa do início dos livros dele', /const position = \{ start: null, free: planPositionRef\.current\?\.free \?\? null \}/.test(app), true)
const r1 = groupRereadOnJoin({ alreadyRead: ['Rute:1', 'Rute:2'], reread: ['Gênesis:1', 'Rute:1'] })
check('9 entrar: anota só o que entrou por causa do grupo', r1, { reread: ['Gênesis:1', 'Rute:1', 'Rute:2'], added: ['Rute:2'] })
check('9 sair: tira só o que entrou por causa do grupo', groupRereadOnLeave({ groupId: 'g1', rereadAdded: r1.added }, r1.reread), ['Gênesis:1', 'Rute:1'])
check('9 trocar de grupo: sai o do anterior antes',
  groupRereadOnJoin({ alreadyRead: ['Jonas:1'], reread: ['Gênesis:1', 'Rute:2'], previous: { rereadAdded: ['Rute:2'] } }),
  { reread: ['Gênesis:1', 'Jonas:1'], added: ['Jonas:1'] })
check('9 escolha antiga (sem a lista): não tira nada', groupRereadOnLeave({ groupId: 'g1' }, ['Rute:1']), ['Rute:1'])
check('9 o App grava a lista junto com a escolha', /const value = \{ \.\.\.next\.groupReading, rereadAdded: answer\.added, goalStamp: groupGoalStamp\(goal\), \.\.\.keepNext \}/.test(app), true)
check('9 escolher outro plano à mão também tira', (app.match(/savePlanReread\(groupRereadOnLeave\(groupReading, planRereadRef\.current\)\)/g) ?? []).length, 2)

// ── 8 e 11 ──
check('8 a primeira marcação do dia registra o começo do dia antes', /groupDayStartDone\(/.test(app), true)
check('11 "ler com o grupo" sem plano liga o plano', /if \(planId === 'none'\) selectPlan\('standard'\)/.test(app), true)

// ── 14: Hoje sem frases que se contradizem ──
check('14 a linha do grupo não fala se hoje está feito', /feit/.test(challengeOnToday({ plan: { status: 'running', endKey: '2027-03-04' } }).line), false)
check('14 atrasado: a linha passa a ser a de como terminar junto', /^Para terminar junto com o grupo/.test(challengeOnToday({ plan: { status: 'running', endKey: '2027-03-04', perDay: 1.7 }, schedule: { status: 'behind' } }).line), true)

// ── 15 a 20 ──
check('15 Ajustar aceita até o teto de "Tempo de leitura"', [MAX_MINUTES === DAILY_MINUTES_MAX, clampMinutes(90)], [true, 90])
const organize = src('src/screens/ReadingOrganizeScreen.jsx')
check('16 Organizar não deixa ficar sem nenhum dia', /if \(!days\.some\(Boolean\)\) return/.test(organize), true)
check('17 dias do Organizar mudam a meta semanal', /async function recalcGoalForReadingDays\(readingDays\) \{[\s\S]{0,500}goalWeekDays\(nextStepDays[\s\S]{0,300}persistWeeklyDays\(goalDays\)/.test(app), true)
const hands = src('src/screens/HandsFreeScreen.jsx')
check('18 mãos-livres não fecha o dia por conta própria', hands.includes("onMarkRoutineStep?.('reading')"), false)
check('19 o livro atual vai pelo id (português), quem mostra traduz', /book: currentSession\.book,/.test(app), true)
const up = [{ book: 'Rute', chStart: 1, chEnd: 1, words: 900 }, { book: 'Isaías', chStart: 1, chEnd: 20, words: 9000 }]
const mins = o => nextReadingMinutes({ upcoming: up, ...o })
check('20 dia de descanso: "Amanhã" é a primeira da fila', mins({ readingDayToday: false }), mins({ readingDoneToday: true }))
check('20 dia de leitura por fazer: "Amanhã" é a segunda', mins({}) !== mins({ readingDayToday: false }), true)

// ── Decisões A–C (migration 0124) ──
const m = src('supabase/migrations/0124_rodada_nova_painel_e_barra_da_leitura_do_grupo.sql')
check('A início novo zera o progresso do grupo', /if old_start is not null and old_start <> p_starts_on then\s*delete from public\.group_reading_goal_progress where group_id = p_group_id;/.test(m), true)
check('B painel: no plano ou separada', /d\.group_reading ->> 'groupId' = target_group_id::text/.test(m) && /group_reading_prefs -> target_group_id::text ->> 'separate'/.test(m) && /case when x\.chose then x\.done end/.test(m), true)
check('C "já leram" pela leitura do grupo nos livros dela', /target_book = any \(public\.group_goal_book_list\(g\.scope, g\.books\)\)/.test(m) && /group_reading_goal_progress pr/.test(m), true)
check('grants: nada para anon', (m.match(/from public, anon;/g) ?? []).length, 3)
check('A aviso de rodada nova no formulário', src('src/components/comunidade/FolhaMetaDoGrupo.jsx').includes("G('formNewRound')"), true)
for (const lang of ['pt', 'en']) {
  check(`textos do painel e da rodada (${lang})`, ['formNewRound', 'panelMemberNotFollowing', 'panelHiddenText'].every(k => typeof STRINGS[lang].groupGoal[k] === 'string'), true)
}

if (failed) { console.log(`\n${failed} verificação(ões) falharam.`); process.exit(1) }
console.log('\nTudo certo.')
