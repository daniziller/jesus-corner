// Consentimento em camadas — uma finalidade por vez, como manda o art. 8º,
// §4º da LGPD (consentimento para finalidades genéricas é nulo).
//
// Por que o app precisa disso e não basta o "aceito os termos": num app de
// leitura bíblica, a existência da conta já revela convicção religiosa, que
// o art. 5º, II classifica como dado sensível. Para dado sensível o art. 11
// não oferece legítimo interesse — sobra consentimento específico e
// destacado, por finalidade.
import { supabase } from '../lib/supabaseClient'

import { POLICY_VERSION } from './policyVersion.js'
import { apiUrl } from '../lib/apiUrl'
import { normEmail, pendingBelongsTo } from '../auth/pendingForAccount.js'
import { clearCampaignCode } from '../analytics/campaignCode.js'
import { startCampaignTrack, clearCampaignTrack, pingCampaign } from '../analytics/campaignTrack.js'
import { currentPlatform } from '../analytics/accountPlatform'
export { POLICY_VERSION }

export const PURPOSES = {
  // Obrigatórios: sem eles não há como operar o serviço contratado.
  TERMS: 'terms',
  SENSITIVE_DATA: 'sensitive_data',
  // Declaração de maioridade (18+) — caixa própria desde a revisão de LGPD
  // de 2026-11-18; o servidor recusa termos sem ela (api/record-consent.js).
  ADULT: 'adult',
  // Opcionais: vêm desmarcados no cadastro e a recusa não pode impedir o
  // uso. No novo aceite (ConsentRefreshScreen) vêm com a escolha anterior.
  MARKETING_EMAIL: 'marketing_email',
  PUBLIC_PROFILE: 'public_profile',
  // Escrita assistida: o texto que a pessoa escreve vai para o modelo de
  // IA, fora do Brasil. Sem ele, os endpoints de IA respondem 403
  // ai_consent_required (api/_lib/aiBudget.js) e o app pede na hora
  // (src/privacy/aiConsentGate.js).
  AI_PROCESSING: 'ai_processing',
  // E-mail do resumo semanal — opt-out (sem linha = recebe).
  WEEKLY_EMAIL: 'weekly_email',
  // Campanhas: ligar à conta o código do anúncio pelo qual a pessoa chegou
  // (analytics/campaignCode.js). A caixa só aparece no cadastro de quem veio
  // por um link de anúncio; o código vai junto no registro (campaignCode).
  // Retirar em Privacidade apaga o código da conta (api/_lib/campaignConsent.js).
  CAMPAIGN_MEASUREMENT: 'campaign_measurement',
  // Contato publicitário (2026-12-15): aceitar contato da equipe de
  // divulgação, um canal por finalidade. O nome e o contato escolhido vão
  // para a lista que a agência vê (api/admin/campaigns.js, op 'contacts').
  // O de telefone leva o número junto no registro (`phone`).
  AD_CONTACT_EMAIL: 'ad_contact_email',
  AD_CONTACT_PHONE: 'ad_contact_phone',
}

export const REQUIRED_PURPOSES = [PURPOSES.TERMS, PURPOSES.SENSITIVE_DATA, PURPOSES.ADULT]

// Envia o conjunto de escolhas para registro no servidor. Falha em silêncio
// de propósito: um erro de rede aqui não pode travar o cadastro de quem já
// concordou na tela. O retry acontece no próximo login (ver ensureConsents).
// Sem sessão ainda (cadastro com confirmação de e-mail ligada: signup() não
// devolve sessão), as escolhas ficam guardadas no aparelho e são enviadas
// na primeira entrada com sessão (flushPendingConsents, chamada por
// App.jsx) — antes se perdiam e toda conta nova caía na tela de
// reconsentimento (varredura 2026-10-25).
const PENDING_KEY = 'jc_pending_consents'

// As escolhas guardadas ficam presas a quem as fez (src/auth/pendingForAccount.js):
// o e-mail do cadastro, ou o provedor escolhido antes do Google/Apple. Só são
// enviadas para essa conta; outra que entrar no mesmo aparelho não herda
// consentimento nenhum (LGPD). Formato antigo (só a lista, sem dono) é
// descartado.
function readPending() {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY) || 'null') } catch { return null }
}
function clearPending() {
  try { localStorage.removeItem(PENDING_KEY) } catch { /* ignora */ }
}
function writePending(consents, owner) {
  const email = normEmail(owner?.email)
  const provider = owner?.provider || null
  if (!email && !provider) return
  const saved = { consents, savedAt: Date.now(), ...(email ? { email } : { provider }) }
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(saved)) } catch { /* sem localStorage */ }
}

// Guarda escolhas para enviar depois — usado antes de entrar com
// Google/Apple (LoginScreen): a conta pode nascer no retorno do provedor, e
// o consentimento precisa vir antes disso. flushPendingConsents envia na
// primeira entrada com sessão, se a conta usar esse provedor.
export function savePendingConsents(consents, { provider } = {}) {
  writePending(consents, { provider })
}

// Envia as escolhas guardadas, se forem da conta que está com sessão. Se
// forem de outra conta (ou de formato antigo), apaga sem enviar. Se o envio
// falhar, ficam guardadas para a próxima entrada dessa mesma conta.
export async function flushPendingConsents() {
  const saved = readPending()
  if (!saved) return false
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return false
  if (!pendingBelongsTo(saved, session.user) || !Array.isArray(saved.consents) || saved.consents.length === 0) {
    clearPending()
    return false
  }
  const ok = await recordConsents(saved.consents)
  if (ok) clearPending()
  return ok
}

// `pendingFor: { email }`: sem sessão (cadastro com confirmação de e-mail),
// as escolhas ficam guardadas presas a esse e-mail. Sem `pendingFor`, nada é
// guardado.
export async function recordConsents(consents, { silent = true, pendingFor = null } = {}) {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    // O código do anúncio segue dentro do registro (enviado agora ou
    // guardado para a primeira entrada): sai do aparelho, para outra conta
    // criada aqui depois não herdar.
    const carriesCampaign = consents.some(c => c.campaignCode)
    // Os passos seguintes (abrir o app, voltar no 3º e no 7º dia, teste,
    // assinatura) são contados por anúncio a partir deste aparelho — ver
    // analytics/campaignTrack.js. O código passa a ficar preso a esta conta.
    const campaignCode = consents.find(c => c.campaignCode)?.campaignCode
    if (!session) {
      if (pendingFor) {
        writePending(consents, pendingFor)
        if (carriesCampaign) clearCampaignCode()
        if (campaignCode) startCampaignTrack(campaignCode, pendingFor)
      }
      throw new Error('not_authenticated')
    }

    const res = await fetch(apiUrl('/api/record-consent'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ consents, policyVersion: POLICY_VERSION, ...(carriesCampaign ? { platform: currentPlatform() } : {}) }),
    })
    // 409: este app é de uma versão da política anterior à do servidor
    // (bundle velho em cache) — quem chama recarrega a página em vez de
    // mostrar "tenta de novo", que nunca daria certo.
    if (res.status === 409) throw new Error('policy_version_mismatch')
    if (!res.ok) throw new Error(`record_consent_failed_${res.status}`)
    if (carriesCampaign) clearCampaignCode()
    const asksPhone = consents.some(c => c.purpose === PURPOSES.AD_CONTACT_PHONE && c.granted)
    const body = campaignCode || asksPhone ? await res.json().catch(() => ({})) : {}
    if (campaignCode) {
      // O servidor diz se contou este cadastro para o anúncio (só conta
      // nova, uma vez, com código ativo). Se não contou, não há o que seguir.
      if (body.campaign === false) clearCampaignTrack()
      else { startCampaignTrack(campaignCode, { userId: session.user.id }); pingCampaign() }
    }
    // O canal telefone não ficou ligado (número recusado ou não gravado): o
    // resto do envio valeu, mas quem pediu só isso precisa saber.
    if (asksPhone && body.phone === false && consents.length === 1) throw new Error('ad_phone_not_saved')
    return true
  } catch (err) {
    console.error('Falha ao registrar consentimento', err)
    if (!silent) throw err
    return false
  }
}

// Estado atual por finalidade: a linha mais recente de cada uma vence, já que
// a tabela é append-only e revogar grava uma linha nova.
export async function getMyConsents() {
  const { data, error } = await supabase
    .from('consents')
    .select('purpose, granted, policy_version, created_at')
    .order('created_at', { ascending: false })

  // Lança (não devolve {}) — devolver vazio virava "falta consentir" e
  // mandava quem já consentiu pra tela de reconsentimento a cada falha de
  // rede; os chamadores já têm .catch(() => false) (varredura 2026-10-25).
  if (error) throw new Error(`consents_read_failed: ${error.message}`)

  const latest = {}
  for (const row of data ?? []) {
    if (!(row.purpose in latest)) latest[row.purpose] = row
  }
  return latest
}

// True quando falta consentimento obrigatório, ou quando o que existe é de
// uma versão anterior da política. Quem chamar deve reapresentar a tela.
//
// Falha FECHADA (revisão de LGPD, 2026-11-18): antes, um erro de leitura
// virava "não precisa" e uma conta nova entrava sem consentimento nenhum.
// Agora, sem conseguir ler, vale o que este aparelho já confirmou para esta
// pessoa nesta versão da política (guardado quando a leitura dá certo) —
// quem já consentiu continua usando sem rede; quem nunca confirmou aqui vê
// a tela de consentimento.
const CONFIRMED_KEY = userId => `jc_consent_ok:${userId}:${POLICY_VERSION}`

// Consentimento dado a uma versão MAIS NOVA que a deste app (versões são
// datas AAAA-MM-DD, comparáveis como texto) também vale: aconteceu de
// verdade (2026-11-26) — a pessoa aceitou a política nova no celular e, no
// PC, o app antigo em cache via a versão "diferente", pedia tudo de novo e
// o servidor recusava o aceite (versão velha), num erro sem saída. A
// pessoa já concordou com um texto que inclui o que este app conhece.
export function isConsentMissing(latest) {
  return REQUIRED_PURPOSES.some(p => {
    const row = latest[p]
    return !row || !row.granted || !row.policy_version || row.policy_version < POLICY_VERSION
  })
}

export async function needsConsentRefresh(userId) {
  try {
    const missing = isConsentMissing(await getMyConsents())
    try {
      if (userId && !missing) localStorage.setItem(CONFIRMED_KEY(userId), '1')
      if (userId && missing) localStorage.removeItem(CONFIRMED_KEY(userId))
    } catch { /* sem localStorage */ }
    return missing
  } catch (err) {
    console.error('Falha ao conferir o consentimento', err)
    try { return !(userId && localStorage.getItem(CONFIRMED_KEY(userId)) === '1') } catch { return true }
  }
}

// Estado atual das finalidades opcionais, com o padrão de cada uma quando
// ainda não há linha — para a tela de Privacidade.
const DEFAULT_WHEN_MISSING = { marketing_email: false, public_profile: false, ai_processing: false, weekly_email: true, ad_contact_email: false, ad_contact_phone: false }
export async function getOptionalConsentState() {
  const latest = await getMyConsents()
  const state = {}
  for (const [purpose, fallback] of Object.entries(DEFAULT_WHEN_MISSING)) {
    state[purpose] = latest[purpose] ? latest[purpose].granted : fallback
  }
  // Campanhas: só entra na tela de quem autorizou no cadastro — para os
  // demais não há nada ligado à conta, logo nada a retirar.
  if (latest[PURPOSES.CAMPAIGN_MEASUREMENT]?.granted) state[PURPOSES.CAMPAIGN_MEASUREMENT] = true
  return state
}

// Liga/desliga uma finalidade opcional. Revogar grava granted=false (a
// tabela é append-only). Lança em caso de erro: a tela precisa saber.
export async function setConsent(purpose, granted) {
  if (REQUIRED_PURPOSES.includes(purpose)) throw new Error('required_purpose')
  await recordConsents([{ purpose, granted }], { silent: false })
}

// Contato publicitário por WhatsApp/telefone: ligar exige o número (o
// servidor recusa sem um número válido); desligar apaga o número.
export async function setAdContactPhone(granted, phone = '') {
  await recordConsents([{ purpose: PURPOSES.AD_CONTACT_PHONE, granted, ...(granted ? { phone } : {}) }], { silent: false })
}

// O número guardado para esse contato ('' se não há) — tela Privacidade.
export async function getAdContactPhone() {
  const { data, error } = await supabase.from('ad_contact_phones').select('phone').maybeSingle()
  if (error) throw new Error(`ad_contact_phone_read_failed: ${error.message}`)
  return data?.phone ?? ''
}
