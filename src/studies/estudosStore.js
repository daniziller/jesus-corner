// estudosStore.js — camada pessoal da área de Estudos unificada (turno 41,
// handoff-estudos-41/). Decisão confirmada com a autora, 2026-09-09: todo
// "plano por tema" do app é um Estudo (guardado em user_data.theme_plans,
// mesmo mecanismo de sempre — ver themePlansStore.js), venha de onde vier
// (`origin`). Os estudos "profundos" antigos (src/data/studies.js) saem da
// navegação — nenhum PNG do pacote 41 mostra esse formato — mas continuam
// no banco, só não aparecem mais aqui.
//
// "Trilhas independentes" (decisão confirmada, mesma conversa): Leitura e
// Estudo continuam sem se pausar um ao outro (ver activeStudyStore.js) —
// não existe "Gênesis pausa em 41 e volta em <data>" com data calculada.
// O modo substituir/soma (41f/41h) e o texto de 41b refletem isso: nos
// dias em que Leitura e Estudo caem juntos, "substituir" tira a Leitura
// SÓ NAQUELE dia (ela continua nos outros dias da semana, sem atraso, sem
// data de volta prevista); "somar" faz as duas acontecerem no mesmo dia.
import { getThemePlans } from '../themePlans/themePlansStore'
import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../lib/apiUrl'
import { getSessionUserId } from '../lib/sessionUser'
import { MAX_STUDIES_PER_MONTH, countCreatedThisMonth, usedThisMonth, quotaState, studyMonth } from './studyGenerationQuota'

export { MAX_STUDIES_PER_MONTH, countCreatedThisMonth }

// Origem de um Estudo pessoal — planos de antes desse campo existir só
// podiam nascer de "criar", então o default é 'created'.
export function estudoOrigin(plan) {
  return plan.origin ?? 'created'
}

// Cota mensal (regra 4 §3), computada aqui só pra UI — o servidor
// reconfere antes de gastar IA de qualquer jeito. Desde 2026-12-09 cada
// geração que deu certo gasta uma vaga (studyGenerationQuota.js);
// `generated` é o total do mês lido por getStudyGenerationsThisMonth. Sem
// ele (ainda carregando), vale a contagem pelos criados salvos.
export function studyQuota(plans, generated = 0) {
  return quotaState(usedThisMonth(generated, plans))
}

// Quantas gerações de estudo a pessoa já fez neste mês (Brasília) — a
// própria linha de study_generations_monthly (migração 0091; a RLS só
// deixa ler a própria). Falha ou sem linha: 0.
export async function getStudyGenerationsThisMonth() {
  const userId = await getSessionUserId()
  if (!userId) return 0
  const { data, error } = await supabase
    .from('study_generations_monthly')
    .select('generated')
    .eq('user_id', userId)
    .eq('month', studyMonth())
    .maybeSingle()
  if (error) { console.error('[estudosStore] getStudyGenerationsThisMonth failed:', error.message); return 0 }
  return data?.generated ?? 0
}

// "Este é o terceiro de setembro" (41b) — por extenso, só até o teto real
// da cota (MAX_STUDIES_PER_MONTH = 4); nunca precisa passar disso, já que
// 41b não abre com a cota esgotada (o cartão preto vira aviso antes).
const ORDINAL_WORDS_PT = ['primeiro', 'segundo', 'terceiro', 'quarto']
const ORDINAL_WORDS_EN = ['first', 'second', 'third', 'fourth']
export function ordinalWord(n, lang) {
  const words = lang === 'en' ? ORDINAL_WORDS_EN : ORDINAL_WORDS_PT
  return words[n - 1] ?? String(n)
}

// "Sete dias sobre ansiedade" (41g) — cardinal por extenso até 30
// (ALLOWED_STUDY_DAYS vai até lá), sem cair pra dígito como
// verseSelectionLabel.js faz de propósito acima de doze (ali é o
// contrário: dígito é o certo pra seleção de versículos — por isso uma
// lista própria aqui, não reaproveitada).
const CARDINAL_WORDS_PT = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte', 'vinte e um', 'vinte e dois', 'vinte e três', 'vinte e quatro', 'vinte e cinco', 'vinte e seis', 'vinte e sete', 'vinte e oito', 'vinte e nove', 'trinta']
const CARDINAL_WORDS_EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven', 'twenty-eight', 'twenty-nine', 'thirty']
export function cardinalWord(n, lang) {
  const words = lang === 'en' ? CARDINAL_WORDS_EN : CARDINAL_WORDS_PT
  return words[n] ?? String(n)
}

export { getThemePlans }

// ── Bloco 3 (41d/41e) — Estudo em ai_studies (ver src/studies/
// studyDayStore.js), não theme_plans. `sessions[i].completedAt` (novo,
// só existe a partir daqui) é a fonte de verdade de "dia feito" — dias
// antigos, de antes desse campo existir, nunca aparecem como feitos
// mesmo que a sessão tenha sido marcada pelo mecanismo antigo
// (studies_completed) — decisão de escopo: 41d/41e substituem o "marcar
// sessão" antigo por completo pra quem usa o modelo novo.
export function currentDayOf(study) {
  const sessions = study?.sessions ?? []
  const index = sessions.findIndex(s => !s.completedAt)
  if (index === -1) return { day: null, index: sessions.length, total: sessions.length, isLastDay: false }
  return { day: sessions[index], index, total: sessions.length, isLastDay: index === sessions.length - 1 }
}

// Próxima data em que `oneStepDays` (ex: stepDays.study, 7 booleanos
// Seg..Dom) volta a cair — usada em 41e ("O dia N+1 fica esperando...
// quarta, 10 de setembro"). Mesma semântica de nextScheduledWeekday
// (stepDaysMath.js), só que devolve uma Date de verdade em vez do índice
// do dia da semana — sem duplicar a lógica de weekday aqui, só o passo de
// "que dia do calendário é esse".
// "O fio das suas respostas" (41g) — chama api/generate-study-synthesis.js
// só quando há 3+ respostas escritas (regra 4 §9); com menos, quem chama
// resolve localmente (ver StudyCompleteScreen.jsx), sem gastar IA.
export async function generateStudySynthesisFor(answers, lang) {
  const { data: { session: authSession } } = await supabase.auth.getSession()
  if (!authSession) throw new Error('not_authenticated')
  const res = await fetch(apiUrl('/api/generate-study-synthesis'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${authSession.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers, lang }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `request_failed_${res.status}`)
  return body.synthesis
}

export function nextScheduledDate(oneStepDays, fromDate = new Date()) {
  const fromIdx = (fromDate.getDay() + 6) % 7 // Mon=0, mesma convenção de WEEKDAY_FULL/DAY_KEYS
  for (let step = 1; step <= 7; step++) {
    const idx = (fromIdx + step) % 7
    if (oneStepDays?.[idx]) {
      const d = new Date(fromDate)
      d.setDate(d.getDate() + step)
      return d
    }
  }
  return null
}
