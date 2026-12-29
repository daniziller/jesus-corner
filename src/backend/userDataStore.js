// Núcleo do backend real: uma linha por usuário na tabela `user_data` (ver
// supabase/migrations/0001_user_data.sql), guardando tudo que antes vivia
// espalhado em stores de localStorage (progresso, streak, notas, pedidos de
// oração, estatísticas de oração, progresso de estudos, plano escolhido).
//
// As 7 stores antigas (progressStore, streakStore, notesStore, prayerStore,
// prayerStatsStore, studiesProgressStore, planStore) viram wrappers finos em
// cima de fetchRow()/updateRow() — mantendo os mesmos nomes de função que já
// eram usados pelas telas, só que agora assíncronos (retornam Promise).
//
// RLS no banco garante que cada usuário só lê/escreve a própria linha, então
// as funções aqui sempre operam sobre "quem estiver autenticado agora" — os
// parâmetros `email` que sobrevivem nas stores antigas existem só pra manter
// a mesma assinatura de chamada das telas, sem uso real.
import { supabase } from '../lib/supabaseClient'
import { computeGuestMergePatch, ONBOARDING_FIELDS } from './guestMergeMath'
import { createWriteTracker } from './refreshMath'

// Exportada (Bloco 2 do redesign) pra que as tabelas novas fora de
// user_data (session_seconds, chapters_read — ver src/backend/
// guestTableStore.js) saibam se há sessão real sem duplicar a chamada.
//
// Lê a sessão guardada (getSession), sem ir à rede. Antes usava getUser(),
// que vai à rede a cada chamada e, numa falha qualquer (sem sinal, 5xx,
// 429), devolvia `user: null` sem lançar — e "sem usuário" aqui quer dizer
// "convidado": fetchRow devolvia a linha local de convidado (vazia) e o
// read-modify-write das stores regravava o progresso real a partir dela,
// ou a escrita caía no localStorage e sumia. Agora:
// - sessão guardada → o id dela;
// - erro ao obter a sessão (ex: renovação do token sem rede) → lança;
// - sem sessão nenhuma → null (convidado), A MENOS que esta aba já tenha
//   visto uma conta: aí a sessão caiu sozinha (saiu em outro aparelho/aba,
//   token revogado) e lança em vez de gravar como convidado. O App zera
//   esse estado (resetSessionGuard) ao sair e ao perceber a saída.
let lastUserId = null

export function resetSessionGuard() {
  lastUserId = null
}

export async function getUserId() {
  let result
  try {
    result = await supabase.auth.getSession()
  } catch {
    throw new Error('session_unavailable')
  }
  if (result.error) throw new Error('session_unavailable')
  const id = result.data?.session?.user?.id ?? null
  if (id) {
    lastUserId = id
    return id
  }
  if (lastUserId) throw new Error('session_lost')
  return null
}

// Convidado (redesign 1g/etapa 7) — "deixar a pessoa ler antes de
// cadastrar". Sem sessão nenhuma, fetchRow/updateRow abaixo passam a
// operar sobre uma linha guardada no localStorage em vez da tabela
// user_data — MESMO FORMATO de linha (completed_keys, plan_id,
// daily_routine, notes, etc.), então as 18 stores que já são wrappers finos
// em cima dessas duas funções (progressStore, planStore, dailyRoutineStore,
// notesStore, highlightsStore, prayerStore...) funcionam pra convidado sem
// precisar de NENHUMA mudança nelas — só estas duas funções precisam saber
// que existe um "modo sem conta". No cadastro, migrateGuestRow() copia essa
// linha local pra dentro da conta recém-criada e apaga o local (ver
// App.jsx/AuthScreen.jsx).
const GUEST_KEY = 'jc_guest_data'

function getGuestRow() {
  try {
    const raw = localStorage.getItem(GUEST_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function setGuestRow(row) {
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(row)) } catch { /* privado/cota cheia — segue sem persistir */ }
  return row
}

// Exportado só pro bootstrap do App.jsx saber, de forma síncrona, se este
// dispositivo já tem progresso de convidado (decide se mostra a pergunta de
// ritmo — OnboardingFlow — ou já retoma direto no meio do app).
export function hasGuestRow() {
  return getGuestRow() !== null
}

// Cópia da linha de convidado (sem apagar nada) — pro cadastro guardar as
// escolhas do onboarding antes da fusão "servidor vence" (ver
// pendingOnboardingChoices.js).
export function peekGuestRow() {
  return getGuestRow()
}

// Copia a linha local do convidado pra dentro da conta que acabou de ser
// criada/logada, e apaga o local — chamado depois de QUALQUER autenticação
// real bem-sucedida (login ou cadastro, ver App.jsx/SignupScreen.jsx). Só
// migra de verdade quando já existe uma sessão real (getUserId() != null);
// chamado sem sessão (ex: o próprio boot do modo convidado) não faz nada,
// então é seguro chamar sem se preocupar em distinguir os dois casos.
//
// SEMPRE "servidor vence" (ver computeGuestMergePatch em guestMergeMath.js)
// — um campo do convidado só entra se o campo da conta estiver vazio.
// NUNCA existiu um jeito seguro de saber, só pelo momento em que esta
// função é chamada, se a conta "acabou de nascer" — havia antes um parâmetro
// `freshAccount` que, quando true, sobrescrevia a linha inteira sem checar
// nada, pensado só pro cadastro. Na prática, QUALQUER carregamento do app
// com uma sessão real ativa E um resto de progresso de convidado no mesmo
// aparelho (ex: alguém testou como convidado nesse navegador antes, ou
// depois, de fazer login numa conta ANTIGA) passava pelo mesmo caminho —
// e apagou de verdade meses de `daily_routine` de uma conta real em
// produção (2026-09-07), porque não havia nenhuma checagem entre "a conta é
// nova" e "existe sessão + resto de convidado". Corrigido removendo esse
// parâmetro: a fusão agora é sempre a mesma, pra toda conta, sem exceção —
// só preenche o que a conta ainda não tinha, nunca troca o que já é real.
// Efeito colateral (e já era assim antes pro caminho de login): um
// cadastro cujo gatilho no banco já cria `plan_id`/`weekly_days` com um
// valor padrão não-vazio não herdaria, por aqui, a escolha feita no
// onboarding nesses campos — por isso o cadastro guarda essas escolhas à
// parte, presas ao e-mail da conta nova (pickOnboardingFields em
// onboarding/pendingOnboardingChoices.js, decisão de 2026-12-09) —
// completed_keys/daily_routine/notes (o que realmente importa) continuam
// migrando normal, porque começam vazios em qualquer conta nova de
// verdade.
export async function migrateGuestRow() {
  const guest = getGuestRow()
  if (!guest) return
  const userId = await getUserId()
  if (!userId) return
  const { updated_at, ...guestPatch } = guest
  const serverRow = await fetchRow()
  // Conta que JÁ tem leitura: as respostas de um onboarding abandonado neste
  // aparelho (ordem, ponto de partida, minutos, dias) não entram — várias
  // dessas colunas são vazias de propósito numa conta real, e a fusão
  // trocava o plano de quem só fez login.
  const accountInUse = Array.isArray(serverRow?.completed_keys) && serverRow.completed_keys.length > 0
  if (accountInUse) for (const key of ONBOARDING_FIELDS) delete guestPatch[key]
  const patch = computeGuestMergePatch(guestPatch, serverRow)
  if (Object.keys(patch).length > 0) await updateRow(patch)
  try { localStorage.removeItem(GUEST_KEY) } catch { /* ignora */ }
}

// Busca a linha inteira do usuário autenticado — ou, sem sessão, a linha
// local de convidado (ver acima). null só quando realmente não há nada (nem
// conta, nem progresso de convidado ainda) ou a linha real ainda não foi
// criada pelo trigger (corrida rara logo após o signup) — isso é um `null`
// LEGÍTIMO, sem erro nenhum (maybeSingle() sem match não seta `error`).
//
// Bug real (varredura geral, 2026-09-19): uma falha de VERDADE do Supabase
// (rede, RLS, sessão expirada) caía no mesmo `return null` de cima —
// indistinguível de "conta nova, ainda sem linha". Toda store construída em
// cima desta função (progressStore, notesStore, dailyRoutineStore,
// planStore, stepDaysStore, aiStudiesStore, highlightsStore, e ~20 outras —
// ver `grep -rl fetchRow\|updateRow src/`) lia esse null como "vazio" e
// seguia normalmente, e o `.catch()` de quem chamava a store nunca disparava
// (a promise nunca rejeitava) — um erro real de leitura ficava indistinguível
// de "usuário sem dado ainda" em TODO o app. Agora lança o erro; `null`
// continua sendo só o caso legítimo (sem sessão/linha ainda não criada).
export async function fetchRow() {
  const userId = await getUserId()
  if (!userId) return getGuestRow()
  const { data, error } = await supabase
    .from('user_data')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

// Serializa ciclos de "lê a linha, muda um campo, escreve a linha de volta"
// (usados por progressStore/dailyRoutineStore/notesStore/etc. pra fazer
// merge incremental num array ou objeto). Sem isso, duas chamadas em
// sequência rápida (ex: marcar várias sessões de leitura seguidas)se
// sobrepõem: a segunda lê o banco antes da escrita da primeira terminar e,
// ao escrever de volta o que leu, apaga silenciosamente o que a primeira
// tinha acabado de salvar. Colocar cada ciclo numa fila garante que a
// leitura de uma chamada só aconteça depois da escrita da anterior.
let writeQueue = Promise.resolve()

const writes = createWriteTracker()

// Relê a conta com o app aberto (refreshAccount em App.jsx) sem apagar nada
// da tela: espera as gravações da fila e devolve null se outra começou
// enquanto lia, se alguma falhou, ou sem conta (o convidado só tem o aparelho).
export async function readWhenSaved(load) {
  await writeQueue
  const seen = writes.seen()
  if (seen == null || !(await getUserId())) return null
  const value = await load()
  return writes.seen() === seen ? value : null
}

export function withRowLock(operation) {
  const result = writes.track(writeQueue.then(operation, operation))
  writeQueue = result.then(() => undefined, () => undefined)
  return result
}

// Atualiza só os campos passados em `patch`, devolvendo a linha inteira já
// atualizada — ou, sem sessão, faz o mesmo merge incremental na linha local
// de convidado (ver fetchRow acima).
//
// Bug real (varredura geral, 2026-09-19, mesma causa de fetchRow acima):
// uma falha de gravação de verdade (rede, RLS, sessão expirada) devolvia
// `null` em vez de lançar — toda store construída aqui em cima tinha um
// fallback tipo `return updated?.notes ?? notes` (o valor local otimista),
// então a chamada "tinha sucesso" mesmo sem nada ter sido escrito no banco.
// A UI mostrava salvo na hora; na próxima abertura do app, o dado real
// (sem a mudança) sobrescrevia o que parecia salvo — perda silenciosa.
// Agora lança o erro; quem chama passa a receber a rejeição de verdade.
export function updateRow(patch) {
  return writes.track(writeRow(patch))
}

async function writeRow(patch) {
  const userId = await getUserId()
  if (!userId) {
    const current = getGuestRow() ?? {}
    return setGuestRow({ ...current, ...patch, updated_at: new Date().toISOString() })
  }
  const { data, error } = await supabase
    .from('user_data')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .select()
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data
}
